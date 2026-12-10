import { describe, expect, it } from 'vitest';
import { indexSubstraitRelations } from '@dvt/substrait-analysis';
import { graphJoin, graphModel } from './canvasRelationGraph.test-support';
import {
  readCanvasRelationalAuthoringDraft,
  restoreCanvasRelationalAuthoringDraft,
  createCanvasRelationalAuthoringDraft,
} from './canvasRelationalAuthoringDraft';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { source } from './canvasRelationalOperator.test-support';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { resolveCanvasDvtCompositionInputs } from './canvasDvtCompositionInputCatalog';
import {
  buildCanonicalTransform,
  SOURCE,
  TRANSFORM,
  EDGE,
} from './canvasOutputProjection.test-support';
import {
  createDvtSubstraitProjectionDraft,
  resolveDvtSubstraitProjectionSource,
} from './canvasDvtSubstraitProjection';
import {
  decodeDvtSubstraitSemanticDocument,
  encodeDvtSubstraitSemanticDocument,
} from './canvasDvtSubstraitSemanticDocument';
import { createSourceDocument } from './canvasSourceDocument';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { applySelectedRelationDerivedOutput } from './canvasSelectedRelationDerivedOutput';
import { changeSelectedRelationOutputs } from './canvasSelectedRelationOutputs';
import { initializeCanvasSourceOutputs } from './canvasSourceOutputDefaults';
import { restoreCanvasOperationConfiguration } from './canvasRetainedOperationConfiguration';
import type { PendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { projectSubstraitToPostgresSql } from '@dvt/postgres-projection';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import {
  applyCanvasInspectorNodeDraft,
  createCanvasInspectorNodeDraft,
} from './canvasInspectorAuthoringModel';
import { createModelOutputDependencyFixture } from './canvasModelOutputDependency.test-support';
import { projectCanvasCanonicalGraphEditing } from './canvasCanonicalGraphEditing';

const orderOutput = { fieldId: 'output:order_id', name: 'order_id', sourceFieldName: 'order_id' };
const customerOutput = {
  fieldId: 'output:customer',
  name: 'customer_name',
  sourceFieldName: 'customer',
};
const producerOutputChanges = {
  reorder: [customerOutput, orderOutput],
  alias: [{ ...orderOutput, name: 'renamed_order' }, customerOutput],
  add: [
    orderOutput,
    customerOutput,
    { fieldId: 'output:extra', name: 'extra', sourceFieldName: 'customer' },
  ],
  remove: [orderOutput],
  type: [orderOutput, customerOutput],
};

function currentPhysicalProducerSource(retype: boolean): typeof SOURCE {
  if (!retype) return SOURCE;
  return {
    ...SOURCE,
    metadata: {
      ...SOURCE.metadata,
      columns: [
        { name: 'order_id', type: 'text', nullable: true },
        { name: 'customer', type: 'text', nullable: true },
      ],
    },
  };
}

describe('relational authoring draft restoration', () => {
  it('reopens the same mixed Read graph when all incoming edges are absent', async () => {
    const graph = await createModelOutputDependencyFixture();
    const editable = projectCanvasCanonicalGraphEditing(graph.consumerDocument, [
      graph.producer.id,
      graph.right.id,
    ])!;
    const persisted = createCanvasRelationalAuthoringDraft({
      ...editable,
      outputRelationId: null,
      positions: new Map(),
    });
    const restored = restoreCanvasRelationalAuthoringDraft(
      JSON.parse(JSON.stringify(persisted)),
      []
    );
    expect(restored?.sources).toEqual(editable.sources);
    expect(restored?.operations).toEqual(editable.operations);
    expect(restored?.sources.every((source) => source.initialOutputFieldIds == null)).toBe(true);
  });

  it('retains a missing producer occurrence for structural repair without inventing publication', async () => {
    const graph = await createModelOutputDependencyFixture();
    const indexed = indexSubstraitRelations(graph.consumerDocument);
    if (!indexed.ok) throw indexed.error;
    const read = [...indexed.index.relations.values()].find(
      (entry) => entry.binding.producerRef?.nodeId === graph.producer.id
    )!;
    const occurrence: PendingSourceOccurrence = {
      sourceNodeId: graph.producer.id,
      read: {
        relation: read.relation,
        fields: read.fields,
        binding: { ...read.binding, displayName: read.binding.displayName! },
      },
    };
    const draft = createCanvasRelationalAuthoringDraft({
      sources: [occurrence],
      operations: [],
      outputRelationId: null,
      positions: new Map([[read.binding.relationId, { x: 120, y: 240 }]]),
    });
    const restored = restoreCanvasRelationalAuthoringDraft(JSON.parse(JSON.stringify(draft)), []);
    expect(restored?.sources).toEqual([occurrence]);
    expect(restored?.sources[0]).not.toHaveProperty('initialOutputFieldIds');
    expect(restored?.outputRelationId).toBeNull();
    expect(restored?.positions.get(read.binding.relationId)).toEqual({ x: 120, y: 240 });
    expect(
      restoreCanvasRelationalAuthoringDraft(
        { ...draft, sources: [{ ...draft.sources[0]!, sourceNodeId: 'different-producer' }] },
        []
      )
    ).toBeNull();
  });

  it.each([
    { x: 360, y: 420 },
    { x: -360, y: -420 },
  ])(
    'retires terminal authority but preserves layout through inspector save and reopening: %j',
    (position) => {
      const { document, session } = graphJoin();
      const model = graphModel(document);
      const positions = { [session.rootId]: position };
      model.metadata = {
        ...model.metadata,
        relationalAuthoringDraft: {
          version: 'v1',
          sources: [],
          operations: [],
          outputRelationId: 'obsolete-root',
          positions,
        },
      };
      const expected = { version: 'v1', sources: [], operations: [], positions };
      const draft = readCanvasRelationalAuthoringDraft(model);
      expect(draft).toEqual(expected);
      const saved = applyCanvasInspectorNodeDraft(model, createCanvasInspectorNodeDraft(model));
      expect(saved.metadata?.relationalAuthoringDraft).toEqual(expected);
      const restored = restoreCanvasRelationalAuthoringDraft(
        readCanvasRelationalAuthoringDraft(saved)!,
        [],
        document
      );
      expect(restored?.outputRelationId).toBe(session.rootId);
      expect(restored?.positions).toEqual(new Map(Object.entries(positions)));
      expect(restored?.operations).toEqual([]);
    }
  );

  it('preserves applied-card and Output positions when creating a save snapshot', () => {
    const positions = new Map([
      ['applied-relation', { x: 180, y: 240 }],
      ['output', { x: 520, y: 100 }],
    ]);
    expect(
      createCanvasRelationalAuthoringDraft({
        sources: [],
        operations: [],
        outputRelationId: 'applied-relation',
        positions,
      }).positions
    ).toEqual(Object.fromEntries(positions));
  });
  const physical = source('orders');
  const input: CanvasDvtCompositionInput = {
    ...physical,
    fields: physical.fields.map((field) => ({
      name: field.name,
      dataType: field.type,
      joinDataType: field.type,
    })),
  };

  it.each([false, true])(
    'round-trips independent pending Output preferences (empty: %s)',
    (empty) => {
      const left = createPendingSourceOccurrence(input);
      const right = createPendingSourceOccurrence(input);
      const initialOutputFieldIds = empty ? [] : [left.read.fields[1]!.fieldId];
      const selected = { ...left, initialOutputFieldIds };
      const draft = createCanvasRelationalAuthoringDraft({
        sources: [selected, right],
        operations: [],
        outputRelationId: null,
        positions: new Map(),
      });
      expect(draft.sources[0]).toHaveProperty('initialOutputFieldIds', initialOutputFieldIds);
      expect(draft.sources[1]).toHaveProperty('initialOutputFieldIds', right.initialOutputFieldIds);
      const restored = restoreCanvasRelationalAuthoringDraft(JSON.parse(JSON.stringify(draft)), [
        input,
      ]);
      expect(restored?.sources).toEqual([selected, right]);
      expect(restored?.sources[0]?.read).toEqual(left.read);
      expect(input.inputBindings).toBeUndefined();
    }
  );

  it('normalizes an absent legacy preference from the current producer default without narrowing its Read', () => {
    const admitted: CanvasDvtCompositionInput = {
      ...input,
      inputBindings: {
        version: 'v1',
        fields: [{ inputId: 'published-second', producerFieldId: input.fields[1]!.name }],
      },
    };
    const occurrence = createPendingSourceOccurrence(admitted);
    const draft = createCanvasRelationalAuthoringDraft({
      sources: [occurrence],
      operations: [],
      outputRelationId: null,
      positions: new Map(),
    });
    delete draft.sources[0]!.initialOutputFieldIds;
    const restored = restoreCanvasRelationalAuthoringDraft(draft, [admitted]);
    expect(restored?.sources[0]).toHaveProperty('initialOutputFieldIds', [
      occurrence.read.fields[1]!.fieldId,
    ]);
    expect(restored?.sources[0]!.read).toEqual(occurrence.read);
    expect(draft.sources[0]).not.toHaveProperty('initialOutputFieldIds');
  });

  it.each(['semanticDocument', 'configurationDocument'] as const)(
    'preserves consumed Output ownership through disconnected save, reopen and reconnect (%s)',
    async (authority) => {
      const { document, session } = graphJoin();
      const indexed = indexSubstraitRelations(document);
      if (!indexed.ok) throw indexed.error;
      const root = indexed.index.relations.get(indexed.index.rootId)!;
      const reads = [...indexed.index.relations.values()]
        .filter((entry) => entry.relation.relType.case === 'read')
        .sort((left, right) => left.binding.relAnchor - right.binding.relAnchor);
      const sources: PendingSourceOccurrence[] = reads.map((read) => ({
        sourceNodeId: read.binding.displayName!,
        read: { ...read, binding: { ...read.binding, displayName: read.binding.displayName! } },
      }));
      const inputs: CanvasDvtCompositionInput[] = reads.map((read, index) => ({
        nodeId: read.binding.displayName!,
        schema: 'public',
        table: read.binding.displayName!,
        sourceRef: read.binding.sourceRef!,
        fields: ['customer_id', 'name'].map((name) => ({
          name,
          dataType: 'string',
          joinDataType: 'string',
          nullable: true,
        })),
        ...(index === 0
          ? {
              inputBindings: {
                version: 'v1' as const,
                fields: [{ inputId: 'published-name', producerFieldId: 'name' }],
              },
            }
          : {}),
      }));
      try {
        const selected = await changeSelectedRelationOutputs(session, {
          relationId: session.rootId,
          expectedRevision: session.revision,
          outputs: [],
        });
        const saved = createCanvasRelationalAuthoringDraft({
          sources,
          operations: [
            {
              id: root.binding.relationId,
              operation: 'inner_join',
              inputs: authority === 'configurationDocument' ? [null, root.inputs[1]!] : root.inputs,
              [authority]: encodeDvtSubstraitSemanticDocument(selected),
            },
          ],
          outputRelationId: null,
          positions: new Map(),
        });
        const restored = restoreCanvasRelationalAuthoringDraft(
          JSON.parse(JSON.stringify(saved)),
          inputs
        )!;
        expect(restored).not.toBeNull();
        expect(restored.sources.every((source) => source.initialOutputFieldIds == null)).toBe(true);
        const operation =
          authority === 'configurationDocument'
            ? restoreCanvasOperationConfiguration(
                { ...restored.operations[0]!, inputs: root.inputs },
                restored.sources.map((source) => createSourceDocument([source.read], source.read))
              )
            : restored.operations[0]!;
        expect(operation.semanticDocument).toBeDefined();
        const reconnected = await initializeCanvasSourceOutputs({
          document: decodeDvtSubstraitSemanticDocument(operation.semanticDocument!),
          sources: restored.sources,
        });
        expect(reconnected.consumedIds).toEqual([]);
        session.receive(reconnected.document);
        expect((await session.query(null)).fields).toEqual([]);
        for (const read of reads)
          expect(session.locate(read.binding.relationId, session.revision).relation).toEqual(
            read.relation
          );
      } finally {
        session.dispose();
      }
    }
  );

  it('preserves the same Read and field identities when physical column order changes', () => {
    const occurrence = createPendingSourceOccurrence(input);
    const draft = createCanvasRelationalAuthoringDraft({
      sources: [occurrence],
      operations: [],
      outputRelationId: null,
      positions: new Map(),
    });
    const restored = restoreCanvasRelationalAuthoringDraft(draft, [
      {
        ...input,
        fields: [...input.fields].reverse(),
      },
    ]);
    expect(restored?.sources[0]?.read).toEqual(occurrence.read);
    expect(JSON.parse(JSON.stringify(draft))).toEqual(draft);
  });

  it.each(['missing', 'out-of-range'] as const)(
    'refuses restoring a Read with %s identities',
    (fault) => {
      const draft = createCanvasRelationalAuthoringDraft({
        sources: [createPendingSourceOccurrence(input)],
        operations: [],
        outputRelationId: null,
        positions: new Map(),
      });
      const fields = draft.sources[0]!.semanticDocument.sidecar.fields;
      if (fault === 'missing') fields.pop();
      else fields[0]!.outputOrdinal = fields.length;
      expect(restoreCanvasRelationalAuthoringDraft(draft, [input])).toBeNull();
    }
  );

  it.each(['rename', 'add', 'remove', 'type', 'source'] as const)(
    'rejects incompatible physical provenance without silently restoring another field (%s)',
    (change) => {
      const occurrence = createPendingSourceOccurrence(input);
      const draft = createCanvasRelationalAuthoringDraft({
        sources: [occurrence],
        operations: [],
        outputRelationId: null,
        positions: new Map(),
      });
      const fields = [...input.fields];
      if (change === 'rename') fields[0] = { ...fields[0]!, name: 'renamed' };
      if (change === 'add') fields.push({ ...fields[0]!, name: 'extra' });
      if (change === 'remove') fields.pop();
      if (change === 'type') fields[0] = { ...fields[0]!, joinDataType: 'i64' };
      const current = {
        ...input,
        fields,
        sourceRef:
          change === 'source'
            ? { ...physical.sourceRef, sourceObjectId: 'public.other' }
            : physical.sourceRef,
      };
      const before = JSON.stringify(draft);
      expect(restoreCanvasRelationalAuthoringDraft(draft, [current])).toBeNull();
      expect(JSON.stringify(draft)).toBe(before);
    }
  );

  it('keeps a dependent expression bound to its saved field after reopening a reordered source', async () => {
    const occurrence = createPendingSourceOccurrence(input);
    const session = new CanvasRelationAnalysisSession('pending-derived');
    session.receive(createSourceDocument([occurrence.read], occurrence.read));
    try {
      const document = await applySelectedRelationDerivedOutput(session, {
        intent: 'insert',
        relationId: session.rootId,
        expectedRevision: session.revision,
        alias: 'normalized_id',
        formula: 'UPPER(customer_id)',
      });
      const semanticDocument = encodeDvtSubstraitSemanticDocument(document);
      const draft = createCanvasRelationalAuthoringDraft({
        sources: [occurrence],
        operations: [
          {
            id: session.rootId,
            operation: 'field_transform',
            inputs: [occurrence.read.binding.relationId],
            semanticDocument,
          },
        ],
        outputRelationId: null,
        positions: new Map(),
      });
      const restored = restoreCanvasRelationalAuthoringDraft(draft, [
        { ...input, fields: [...input.fields].reverse() },
      ])!;
      expect(restored.sources[0]!.read).toEqual(occurrence.read);
      expect(restored.operations[0]!.semanticDocument).toEqual(semanticDocument);
      const savedField = occurrence.read.fields.find(
        (field) => field.displayName === 'customer_id'
      )!;
      expect(
        session.referencingFields([savedField.fieldId], session.revision).length
      ).toBeGreaterThan(0);
      const sql = (await projectSubstraitToPostgresSql(document)).sql;
      expect(sql).toContain('customer_id AS c0');
      expect(sql).toContain('upper(i0.c0) AS c2');
    } finally {
      session.dispose();
    }
  });

  it.each([
    { change: 'reorder', compatible: true, retype: false },
    { change: 'alias', compatible: true, retype: false },
    { change: 'add', compatible: true, retype: false },
    { change: 'remove', compatible: false, retype: false },
    { change: 'type', compatible: false, retype: true },
  ] as const)(
    'validates published producer identities without rebuilding the local Read ($change)',
    ({ change, compatible, retype }) => {
      const producer = buildCanonicalTransform();
      const consumer = { ...TRANSFORM, id: 'consumer' };
      const dependency = {
        ...EDGE,
        id: 'producer-consumer',
        sourceId: producer.id,
        targetId: consumer.id,
      };
      const resolve = (node: typeof producer, upstream = SOURCE): CanvasDvtCompositionInput =>
        resolveCanvasDvtCompositionInputs({
          nodes: [upstream, node, consumer],
          edges: [EDGE, dependency],
          targetNodeId: consumer.id,
        })[0]!;
      const input = resolve(producer);
      const occurrence = createPendingSourceOccurrence(input);
      const otherOccurrence = createPendingSourceOccurrence(input);
      const draft = createCanvasRelationalAuthoringDraft({
        sources: [occurrence, otherOccurrence],
        operations: [],
        outputRelationId: null,
        positions: new Map(),
      });
      const upstream = currentPhysicalProducerSource(retype);
      const document = createDvtSubstraitProjectionDraft({
        source: resolveDvtSubstraitProjectionSource(upstream)!,
        targetNodeId: producer.id,
        outputs: producerOutputChanges[change],
      });
      const current = applyDvtSubstraitSemanticDocument(
        producer,
        encodeDvtSubstraitSemanticDocument(document)
      );
      const restored = restoreCanvasRelationalAuthoringDraft(draft, [resolve(current, upstream)]);
      if (!compatible) {
        expect(restored).toBeNull();
        return;
      }
      expect(restored?.sources[0]?.read).toEqual(occurrence.read);
      expect(restored?.sources[1]?.read).toEqual(otherOccurrence.read);
      const leftIds = new Set(restored!.sources[0]!.read.fields.map((f) => f.fieldId));
      expect(restored!.sources[1]!.read.fields.every((f) => !leftIds.has(f.fieldId))).toBe(true);
    }
  );

  it.each([false, true])(
    'retires completed wiring without reviving it on save (disconnected: %s)',
    (disconnected) => {
      const { document, session } = graphJoin();
      const draft = {
        version: 'v1' as const,
        sources: [],
        operations: [],
        outputRelationId: disconnected ? null : session.rootId,
        positions: {},
      };
      const model = graphModel(document);
      model.metadata = { ...model.metadata, relationalAuthoringDraft: draft };
      const expected = disconnected ? draft : null;
      expect(readCanvasRelationalAuthoringDraft(model)).toEqual(expected);
      const inspector = createCanvasInspectorNodeDraft(model);
      expect(inspector.relationalAuthoringDraft ?? null).toEqual(expected);
      const saved = applyCanvasInspectorNodeDraft(model, inspector);
      expect(saved.metadata?.relationalAuthoringDraft ?? null).toEqual(expected);
    }
  );

  it('restores only work that is not already part of the applied semantic tree', () => {
    const { document, session } = graphJoin();
    const indexed = indexSubstraitRelations(document);
    if (!indexed.ok) throw indexed.error;
    const pendingId = 'pending-operation:aggregate';
    const restored = restoreCanvasRelationalAuthoringDraft(
      {
        version: 'v1',
        sources: [],
        operations: [
          {
            relationId: session.rootId,
            operation: 'inner_join',
            inputs: [...indexed.index.relations.get(session.rootId)!.inputs],
          },
          {
            relationId: pendingId,
            operation: 'aggregate',
            inputs: [session.rootId],
          },
        ],
        outputRelationId: pendingId,
        positions: {
          [session.rootId]: { x: 10, y: 20 },
          [pendingId]: { x: 30, y: 40 },
        },
      },
      [],
      document
    );

    expect(restored?.operations).toEqual([
      expect.objectContaining({ id: pendingId, inputs: [session.rootId] }),
    ]);
    expect(restored?.positions.size).toBe(2);
  });
});
