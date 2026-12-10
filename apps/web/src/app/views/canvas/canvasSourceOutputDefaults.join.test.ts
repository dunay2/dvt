import { assert, describe, expect, it } from 'vitest';
import type { JoinRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { initializeCanvasSourceOutputs } from './canvasSourceOutputDefaults';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { source } from './canvasRelationalOperator.test-support';
import type { SubstraitDocument, SubstraitRelationIndex } from '@dvt/substrait-analysis';
import { createSourceJoin } from './canvasSourceJoin';
import { composeSourceRelation } from './canvasComposeSourceRelation';
import { documentIndex, fixture, pending } from './canvasSourceOutputDefaults.test-support';

function rootJoin(document: SubstraitDocument): JoinRel {
  const root = document.plan.relations[0]!.relType;
  assert(root.case === 'root', 'Expected root.');
  const relation = root.value.input!.relType;
  assert(relation.case === 'join', 'Expected JOIN.');
  return relation.value;
}

async function addShippingJoin(
  preparation: CanvasRelationAnalysisSession
): Promise<SubstraitDocument> {
  const input = source('shipping');
  const current = await preparation.query(null);
  return composeSourceRelation(preparation, {
    relationId: preparation.rootId,
    expectedRevision: preparation.revision,
    operation: 'inner_join',
    predicate: {
      leftSourceFieldId: current.bindings[0]!.fieldId,
      rightFieldName: 'customer_id',
    },
    input: {
      ...input,
      fields: input.fields.map((field) => ({
        name: field.name,
        dataType: 'text',
        joinDataType: field.type,
      })),
    },
  });
}

function expectOriginalRelations(
  before: SubstraitRelationIndex,
  after: SubstraitRelationIndex
): void {
  for (const [id, entry] of before.relations) {
    const actual = after.relations.get(id)!;
    if (id !== before.rootId) {
      expect(actual.relation).toEqual(entry.relation);
      expect(actual.fields).toEqual(entry.fields);
    }
    if (entry.relation.relType.case !== 'join') continue;
    assert(actual.relation.relType.case === 'join', 'Expected retained JOIN.');
    expect(actual.relation.relType.value.expression).toEqual(
      entry.relation.relType.value.expression
    );
  }
}

describe('JOIN output and source occurrence preferences', () => {
  it('selects the occurrence contribution only at the root, retaining Reads and ON', async () => {
    const { document, reads } = fixture();
    const read = reads[0]!;
    const initialized = await initializeCanvasSourceOutputs({
      document,
      sources: [pending(read, [read.fields[0]!.fieldId])],
    });
    const session = new CanvasRelationAnalysisSession('result');
    session.receive(initialized.document);
    expect(
      (await session.query(null)).bindings
        .filter((field) => field.parentFieldId == null)
        .map((field) => field.displayName)
    ).toEqual(['id', 'orders_id_2', 'amount']);
    expect(initialized.consumedIds).toEqual([read.binding.relationId]);
    const before = rootJoin(document);
    const after = rootJoin(initialized.document);
    expect(after.left).toEqual(before.left);
    expect(after.right).toEqual(before.right);
    expect(after.expression).toEqual(before.expression);
    session.dispose();
  });

  it('applies independent preferences at the terminal of a nested JOIN without narrowing the intermediate JOIN', async () => {
    const initial = fixture();
    const preparation = new CanvasRelationAnalysisSession('nested-terminal-preparation');
    try {
      preparation.receive(initial.document);
      const document = await addShippingJoin(preparation);
      const before = documentIndex(document);
      const intermediateId = before.relations.get(before.rootId)!.inputs[0]!;
      expect((await preparation.query(intermediateId)).fields).toHaveLength(4);
      const left = before.relations.get(initial.reads[0]!.binding.relationId)!;
      const right = before.relations.get(initial.reads[1]!.binding.relationId)!;
      const sources = [pending(left, [left.fields[1]!.fieldId]), pending(right, [])];
      const original = globalThis.structuredClone(document);
      const result = await initializeCanvasSourceOutputs({ document, sources });
      const after = documentIndex(result.document);
      const oracle = new CanvasRelationAnalysisSession('nested-terminal-oracle');
      try {
        oracle.receive(result.document);
        expect((await oracle.query(null)).bindings.map((field) => field.displayName)).toEqual([
          'country',
          'customer_id',
          'name',
        ]);
        expect((await oracle.query(intermediateId)).fields).toHaveLength(4);
        expectOriginalRelations(before, after);
        expect(result.consumedIds).toEqual(
          sources.map((occurrence) => occurrence.read.binding.relationId)
        );
        expect(document).toEqual(original);
        expect(sources[0]!.read.relation).toEqual(left.relation);
        expect(sources[1]!.initialOutputFieldIds).toEqual([]);
      } finally {
        oracle.dispose();
      }
    } finally {
      preparation.dispose();
    }
  });

  it('keeps self-JOIN preferences independent when both occurrences publish the same names', async () => {
    const input = source('client');
    const document = createSourceJoin({
      left: { source: input, fields: ['customer_id', 'name'] },
      right: { source: input, fields: ['customer_id', 'name'] },
      leftFieldName: 'customer_id',
      rightFieldName: 'customer_id',
      targetNodeId: 'model',
    });
    const before = documentIndex(document);
    const reads = [...before.relations.values()]
      .filter((entry) => entry.relation.relType.case === 'read')
      .sort((left, right) => left.binding.relAnchor - right.binding.relAnchor);
    const retained = before.relations
      .get(before.rootId)!
      .fields.find((field) => field.sourceFieldId === reads[1]!.fields[1]!.fieldId)!;
    const sources = [pending(reads[0]!, []), pending(reads[1]!, [reads[1]!.fields[1]!.fieldId])];
    const result = await initializeCanvasSourceOutputs({ document, sources });
    const oracle = new CanvasRelationAnalysisSession('self-join-terminal');
    try {
      oracle.receive(result.document);
      expect((await oracle.query(null)).bindings.map((field) => field.fieldId)).toEqual([
        retained.fieldId,
      ]);
      expect((await oracle.query(null)).bindings.map((field) => field.displayName)).toEqual([
        retained.displayName,
      ]);
      expect(oracle.locate(reads[0]!.binding.relationId, oracle.revision).relation).toEqual(
        reads[0]!.relation
      );
      expect(oracle.locate(reads[1]!.binding.relationId, oracle.revision).relation).toEqual(
        reads[1]!.relation
      );
      expect(result.consumedIds).toEqual(reads.map((entry) => entry.binding.relationId));
    } finally {
      oracle.dispose();
    }
  });
});
