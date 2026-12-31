import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { filterProjectionInputFixture } from './canvasFilterProjection.test-support';
import { describe, expect, it } from 'vitest';
import { selectGraphNodeCardColumns } from './canvasGraphNodeColumnProjection';
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  createDvtSubstraitProjectionDraft,
  encodeDvtSubstraitProjectionDocument,
  resolveDvtSubstraitProjectionSource,
} from './canvasDvtSubstraitProjection';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { projectCanvasNodePresentationTruth } from './canvasNodePresentationProjection';
import { createProducerInput } from '@dvt/substrait-analysis';
import { createSourceDocument } from './canvasSourceDocument';
import {
  createModelOutputDependencyFixture,
  createIncompatibleRetainedModelFixture,
  selectModelDependencyOutputs,
} from './canvasModelOutputDependency.test-support';
import {
  SOURCE,
  SOURCE_REF,
  buildSource,
  buildTransform,
  windowFixture,
  buildCanonicalTransform,
} from './canvasNodePresentationProjection.test-support';

describe('projectCanvasNodePresentationTruth', () => {
  it('preserves current Input columns but grants no Output or field-repair capability for a disconnected producer', async () => {
    const graph = await createModelOutputDependencyFixture();
    const args = {
      node: graph.consumer,
      nodes: graph.nodes,
      edges: graph.edges.filter((edge) => edge.sourceId !== graph.producer.id),
    };
    const before = structuredClone(args);
    const truth = await projectCanvasNodePresentationTruth(args);
    expect(truth.relationalComposition?.state).toBe('incomplete');
    expect(truth.columns.state).toBe('unavailable');
    expect(truth.columns.visible).toEqual([]);
    expect(truth.columns.inherited.map((column) => column.name)).toEqual(['order_id', 'country']);
    expect(truth.inputBindingPosture).toBe('unavailable');
    expect(truth.code.kind).toBe('unavailable');
    expect(args).toEqual(before);
  });
  it('does not publish a refreshed Output when retained input recovery rejects a valid producer type change', async () => {
    const graph = await createIncompatibleRetainedModelFixture();
    const args = { node: graph.consumer, nodes: graph.nodes, edges: graph.edges };
    const before = structuredClone(args);
    const truth = await projectCanvasNodePresentationTruth(args);
    expect(truth.columns.state).toBe('unavailable');
    expect(truth.inputBindingPosture).toBe('unavailable');
    expect(truth.columns.visible).toEqual([]);
    expect(truth.relationalComposition?.state).toBe('unresolved');
    expect(args).toEqual(before);
  });
  it('retains unresolved implicit Input slots while an affected model Output stays unavailable', async () => {
    const graph = await createModelOutputDependencyFixture();
    const producer = await selectModelDependencyOutputs(graph.producer, ['customer']);
    const truth = await projectCanvasNodePresentationTruth({
      node: graph.consumer,
      nodes: graph.nodes.map((node) => (node.id === producer.id ? producer : node)),
      edges: graph.edges,
    });
    expect(truth.columns.state).toBe('unavailable');
    expect(truth.inputBindingPosture).toBe('repair-only');
    expect(truth.relationalComposition?.state).toBe('incomplete');
    expect(
      truth.inputBindings
        ?.filter((input) => input.state === 'unresolved')
        .map((input) => input.name)
        .sort()
    ).toEqual(['amount', 'order_id']);
  });
  it('publishes an imported Source default selection as explicitly ready', async () => {
    const truth = await projectCanvasNodePresentationTruth({
      node: SOURCE,
      nodes: [SOURCE],
      edges: [],
    });
    expect(truth.columns.state).toBe('ready');
    expect(truth.columns.visible.map((column) => column.name)).toEqual([
      'order_id',
      'customer',
      'amount',
    ]);
  });

  it('does not fall back to imported physical columns for malformed Source authority', async () => {
    const source = {
      ...SOURCE,
      metadata: { ...SOURCE.metadata, transformAuthoring: { broken: true } },
    };
    const truth = await projectCanvasNodePresentationTruth({
      node: source,
      nodes: [source],
      edges: [],
    });
    expect(truth.columns.state).toBe('unavailable');
    expect(truth.columns.visible).toEqual([]);
  });

  it('exposes canonical filter code while preserving the Source column presentation', async () => {
    const source = resolveDvtSubstraitProjectionSource(SOURCE);

    if (source == null) throw new Error('Expected admitted fixtures.');
    const filtered = await filterProjectionInputFixture(
      createDvtSubstraitProjectionDraft({
        source,
        targetNodeId: SOURCE.id,
        outputs: source.fields.map((field) => ({
          fieldId: `output:${field.name}`,
          name: field.name,
          sourceFieldName: field.name,
        })),
      }),
      {
        fieldId: 'output:customer',

        value: 'Ada',
      }
    );
    const filteredSource = applyDvtSubstraitSemanticDocument(
      SOURCE,
      encodeDvtSubstraitSemanticDocument(filtered)
    );

    const truth = await projectCanvasNodePresentationTruth({
      node: filteredSource,
      nodes: [filteredSource],
      edges: [],
    });

    expect(truth.code).toMatchObject({ kind: 'canonical', language: 'json' });
    expect(truth.columns.visible.map((column) => column.name)).toEqual([
      'order_id',
      'customer',
      'amount',
    ]);
  });

  it('projects canonical code and transformed columns from Substrait authority', async () => {
    const transform = buildCanonicalTransform();
    const truth = await projectCanvasNodePresentationTruth({
      node: transform,
      nodes: [SOURCE, transform],
      edges: [{ sourceId: SOURCE.id, targetId: transform.id }],
    });

    expect(truth.code).toMatchObject({ kind: 'canonical', language: 'json' });
    expect(truth.columns.visible).toEqual([
      expect.objectContaining({
        name: 'customer_clean',
        provenance: 'declared',
        sourceFieldName: 'customer',
        operations: ['trim'],
      }),
      expect.objectContaining({ name: 'order_id', provenance: 'inherited' }),
      expect.objectContaining({ name: 'customer', provenance: 'inherited' }),
      expect.objectContaining({ name: 'amount', provenance: 'inherited' }),
    ]);
  });

  it('scopes chained FieldId matches to the immediate upstream Model', async () => {
    const sourceA = buildSource('source-a', false);
    const sourceB = buildSource('source-b', true);
    const sourceProjectionA = resolveDvtSubstraitProjectionSource(sourceA);
    const sourceProjectionB = resolveDvtSubstraitProjectionSource(sourceB);
    if (sourceProjectionA == null || sourceProjectionB == null) {
      throw new Error('Expected source projections.');
    }
    const upstreamDraftA = createDvtSubstraitProjectionDraft({
      source: sourceProjectionA,
      targetNodeId: 'upstream-a',
      outputs: [{ fieldId: 'shared:customer', name: 'customer', sourceFieldName: 'customer' }],
    });
    const upstreamDraftB = createDvtSubstraitProjectionDraft({
      source: sourceProjectionB,
      targetNodeId: 'upstream-b',
      outputs: [{ fieldId: 'shared:customer', name: 'customer', sourceFieldName: 'customer' }],
    });
    const upstreamA = buildTransform(
      'upstream-a',
      encodeDvtSubstraitProjectionDocument(upstreamDraftA)
    );
    const upstreamB = buildTransform(
      'upstream-b',
      encodeDvtSubstraitProjectionDocument(upstreamDraftB)
    );
    const input = createProducerInput(
      { nodeId: upstreamB.id, name: upstreamB.name, document: upstreamDraftB },
      1
    );
    const downstream = buildTransform(
      'downstream',
      encodeDvtSubstraitSemanticDocument(createSourceDocument([input], input))
    );

    const truth = await projectCanvasNodePresentationTruth({
      node: downstream,
      nodes: [sourceA, sourceB, upstreamA, upstreamB, downstream],
      edges: [
        { sourceId: sourceA.id, targetId: upstreamA.id },
        { sourceId: sourceB.id, targetId: upstreamB.id },
        { sourceId: upstreamA.id, targetId: downstream.id },
        { sourceId: upstreamB.id, targetId: downstream.id },
      ],
    });

    expect(selectGraphNodeCardColumns(truth)).toEqual([
      expect.objectContaining({
        reference: input.fields[0]!.fieldId,
        sourceNodeId: upstreamB.id,
        sourceNodeName: upstreamB.name,
        nullable: true,
      }),
    ]);
  });
  it.each([Type_Nullability.REQUIRED, Type_Nullability.NULLABLE])(
    'preserves the canonical window result nullability %s independently of its ordering column',
    async (nullability) => {
      const { nullableSource, transform } = windowFixture(nullability);
      const truth = await projectCanvasNodePresentationTruth({
        node: transform,
        nodes: [nullableSource, transform],
        edges: [{ sourceId: nullableSource.id, targetId: transform.id }],
      });

      expect(truth.columns.declared.find((column) => column.name === 'row_id')).toMatchObject({
        operations: ['ROW_NUMBER'],
        nullable: nullability === Type_Nullability.NULLABLE,
      });
    }
  );
  it('preserves canonical outputs and nullability despite unrelated inputs and physical metadata', async () => {
    const transform = buildCanonicalTransform();
    const secondSource: CanonicalNode = {
      ...SOURCE,
      id: 'source-health-check',
      name: 'health_check',
      metadata: {
        ...SOURCE.metadata,
        tableName: 'health_check',
        connectedSourceRef: {
          ...SOURCE_REF,
          sourceObjectId: 'core.health_check',
        },
        columns: [
          { name: 'id', type: 'integer' },
          { name: 'created_at', type: 'timestamp without time zone' },
        ],
      },
    };

    const truth = await projectCanvasNodePresentationTruth({
      node: transform,
      nodes: [SOURCE, secondSource, transform],
      edges: [
        { sourceId: SOURCE.id, targetId: transform.id },
        { sourceId: secondSource.id, targetId: transform.id },
      ],
    });

    expect(truth.columns.declared).toEqual([
      expect.objectContaining({
        name: 'customer_clean',
        sourceNodeId: SOURCE.id,
        sourceFieldName: 'customer',
        operations: ['trim'],
        nullable: true,
      }),
    ]);
    expect(truth.relationalComposition).toMatchObject({
      state: 'pending',
      connectedInputCount: 2,
      pendingInputCount: 1,
    });
  });
  it('does not invent outputs through an unauthored consumer and keeps sink declarations authoritative', async () => {
    const transform: CanonicalNode = {
      ...buildCanonicalTransform(),
      metadata: {},
    };
    const sink: CanonicalNode = {
      id: 'sink-orders',
      name: 'Orders sink',
      pluginId: 'dvt',
      kind: 'dvt:sink',
      role: 'output',
      status: 'idle',
      tags: [],
      metadata: {},
    };
    const edges: CanonicalEdge[] = [
      {
        id: 'source-transform',
        sourceId: SOURCE.id,
        targetId: transform.id,
        relation: 'lineage',
      },
      {
        id: 'transform-sink',
        sourceId: transform.id,
        targetId: sink.id,
        relation: 'lineage',
      },
    ];

    expect(
      (
        await projectCanvasNodePresentationTruth({
          node: sink,
          nodes: [SOURCE, transform, sink],
          edges,
        })
      ).columns.visible
    ).toEqual([]);
    const consumerTruth = await projectCanvasNodePresentationTruth({
      node: transform,
      nodes: [SOURCE, transform, sink],
      edges,
    });
    expect(consumerTruth.inputBindings?.map((input) => input.name)).toEqual([
      'order_id',
      'customer',
      'amount',
    ]);
    expect(consumerTruth.columns.visible).toEqual([]);

    const declaredSink = {
      ...sink,
      metadata: { columns: [{ name: 'declared_id', type: 'uuid' }] },
    };
    expect(
      (
        await projectCanvasNodePresentationTruth({
          node: declaredSink,
          nodes: [SOURCE, transform, declaredSink],
          edges,
        })
      ).columns.visible
    ).toEqual([expect.objectContaining({ name: 'declared_id', provenance: 'declared' })]);
  });
});
