import { assert, describe, expect, it } from 'vitest';
import { initializeCanvasSourceOutputs } from './canvasSourceOutputDefaults';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { source } from './canvasRelationalOperator.test-support';
import { readRelationStructure, type SubstraitRelationIndex } from '@dvt/substrait-analysis';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { configureTestJoin } from './stagedAnalysisContext.test-support';
import { createCanvasStagedOperation, connectCanvasStagedOperation } from './canvasStagedOperation';
import { decodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { documentIndex, fixture, pending } from './canvasSourceOutputDefaults.test-support';

function expectSameRootInputs(before: SubstraitRelationIndex, after: SubstraitRelationIndex): void {
  const beforeRoot = before.relations.get(before.rootId)!.relation;
  const afterRoot = after.relations.get(after.rootId)!.relation;
  expect(readRelationStructure(afterRoot).inputs).toEqual(readRelationStructure(beforeRoot).inputs);
  if (beforeRoot.relType.case === 'join') {
    assert(afterRoot.relType.case === 'join', 'Expected retained JOIN.');
    expect(afterRoot.relType.value.type).toBe(beforeRoot.relType.value.type);
    expect(afterRoot.relType.value.expression).toEqual(beforeRoot.relType.value.expression);
  }
}

describe('pending Source terminal Output initialization', () => {
  it.each([
    { operation: 'join', reversed: false },
    { operation: 'join', reversed: true },
    { operation: 'cross', reversed: false },
    { operation: 'cross', reversed: true },
  ] as const)(
    'initializes both restricted Sources atomically in $operation with reversed preferences $reversed',
    async ({ operation, reversed }) => {
      const { document, reads } = fixture(operation);
      const sources = reads.map((read) => pending(read, [read.fields[0]!.fieldId]));
      if (reversed) sources.reverse();
      const before = documentIndex(document);
      const snapshot = globalThis.structuredClone({ document, sources });
      const selectedIds = new Set(reads.map((read) => read.fields[0]!.fieldId));
      const retained = before.relations
        .get(before.rootId)!
        .fields.filter((field) => selectedIds.has(field.sourceFieldId!));
      const result = await initializeCanvasSourceOutputs({
        document,
        sources,
        deniedInputs: new Set(reads.map((read) => read.fields[1]!.fieldId)),
      });
      const after = documentIndex(result.document);
      expectSameRootInputs(before, after);
      const oracle = new CanvasRelationAnalysisSession('joint-source-default-oracle');
      try {
        oracle.receive(result.document);
        const output = await oracle.query(null);
        expect(output.bindings.map((field) => field.fieldId)).toEqual(
          retained.map((field) => field.fieldId)
        );
        expect(output.bindings.map((field) => field.displayName)).toEqual(
          retained.map((field) => field.displayName)
        );
        expect(result.consumedIds).toEqual(sources.map((item) => item.read.binding.relationId));
        for (const [id, entry] of before.relations)
          if (id !== before.rootId) expect(after.relations.get(id)).toEqual(entry);
        expect({ document, sources }).toEqual(snapshot);
      } finally {
        oracle.dispose();
      }
    }
  );

  it.each(['denied', 'unknown'] as const)(
    'rejects a later %s preference without changing the document or consuming intent',
    async (failure) => {
      const { document, reads } = fixture();
      const left = reads[0]!,
        right = reads[1]!;
      const sources = [
        pending(left, [left.fields[0]!.fieldId]),
        pending(right, [failure === 'denied' ? right.fields[1]!.fieldId : 'unknown-field']),
      ];
      const snapshot = globalThis.structuredClone({ document, sources });
      await expect(
        initializeCanvasSourceOutputs({
          document,
          sources,
          deniedInputs: new Set([right.fields[1]!.fieldId]),
        })
      ).rejects.toThrow('Source Output publication is unavailable.');
      expect({ document, sources }).toEqual(snapshot);
    }
  );

  it('materializes the producer publication default for a newly dropped partial physical Source', async () => {
    const inputs: CanvasDvtCompositionInput[] = ['client', 'orders'].map((name) => {
      const input = source(name);
      return {
        ...input,
        fields: input.fields.map((field) => ({
          name: field.name,
          dataType: 'text',
          joinDataType: field.type,
        })),
      };
    });
    inputs[0] = {
      ...inputs[0]!,
      inputBindings: {
        version: 'v1',
        fields: [{ inputId: 'published-name', producerFieldId: 'name' }],
      },
    };
    const sources = inputs.map(createPendingSourceOccurrence);
    const excluded = sources[0]!.read.fields[0]!.fieldId;
    const included = sources[0]!.read.fields[1]!.fieldId;
    expect(sources[0]!.initialOutputFieldIds).toEqual([included]);
    let operation = createCanvasStagedOperation('inner_join');
    operation = connectCanvasStagedOperation(operation, 0, sources[0]!.read.binding.relationId);
    operation = connectCanvasStagedOperation(operation, 1, sources[1]!.read.binding.relationId);
    const configured = configureTestJoin(
      operation,
      [inputs, sources, [operation]],
      '"L.customer_id" = "R.customer_id"'
    );
    expect(configured.semanticDocument).toBeDefined();
    const document = decodeDvtSubstraitSemanticDocument(configured.semanticDocument!);
    const result = await initializeCanvasSourceOutputs({ document, sources });
    const oracle = new CanvasRelationAnalysisSession('publication-default-oracle');
    try {
      oracle.receive(result.document);
      const output = await oracle.query(null);
      expect(output.fields).toHaveLength(3);
      expect(output.bindings.some((field) => field.sourceFieldId === excluded)).toBe(false);
      expect(output.bindings.some((field) => field.sourceFieldId === included)).toBe(true);
      expect(oracle.locate(sources[0]!.read.binding.relationId, oracle.revision).relation).toEqual(
        sources[0]!.read.relation
      );
    } finally {
      oracle.dispose();
    }
  });

  it('does not consume preferences of unrelated Sources and honours cancellation', async () => {
    const { document } = fixture();
    const other = fixture().reads[0]!;
    expect(
      (await initializeCanvasSourceOutputs({ document, sources: [pending(other, [])] })).consumedIds
    ).toEqual([]);
    const controller = new AbortController();
    controller.abort();
    await expect(
      initializeCanvasSourceOutputs({ document, sources: [], signal: controller.signal })
    ).rejects.toThrow();
  });

  it('permits omitting an unavailable Source field while retaining an admitted direct output', async () => {
    const { document, reads } = fixture();
    const read = reads[0]!;
    const result = await initializeCanvasSourceOutputs({
      document,
      sources: [pending(read, [read.fields[0]!.fieldId])],
      deniedInputs: new Set([read.fields[1]!.fieldId]),
    });
    const oracle = new CanvasRelationAnalysisSession('denied-default-oracle');
    try {
      oracle.receive(result.document);
      expect((await oracle.query(null)).bindings.map((field) => field.displayName)).toEqual([
        'id',
        'orders_id_2',
        'amount',
      ]);
      expect(oracle.locate(read.binding.relationId, oracle.revision).relation).toEqual(
        read.relation
      );
    } finally {
      oracle.dispose();
    }
  });

  it('does not consume a complete default after publication authority revokes a field', async () => {
    const { document, reads } = fixture();
    const read = reads[0]!;
    const sources = [
      pending(
        read,
        read.fields.filter((field) => field.parentFieldId == null).map((field) => field.fieldId)
      ),
    ];
    await expect(
      initializeCanvasSourceOutputs({
        document,
        sources,
        deniedInputs: new Set([read.fields[0]!.fieldId]),
      })
    ).rejects.toThrow();
    expect(sources[0]!.initialOutputFieldIds).toHaveLength(2);
  });
});
