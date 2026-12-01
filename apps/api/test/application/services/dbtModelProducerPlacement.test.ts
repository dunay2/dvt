/** Verify persisted model placements when sampled alone and published with a consuming Model. */
import { PlanRelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { create } from '@bufbuild/protobuf';
import {
  DVT_SUBSTRAIT_PROFILE_REF_V1,
  DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
  encodeDvtSubstraitPlanV1,
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { PlannerFacade } from '@dvt/planner';
import { createProducerInput, type SubstraitDocument } from '@dvt/substrait-analysis';
import { expect, it, vi } from 'vitest';

import { AUTHORIZATION_ACTION } from '../../../src/application/ports/accessDecision.js';
import type { ICanvasTransformDataSampleProbe } from '../../../src/application/ports/canvasTransformDataSample.js';
import type { IWarehouseConnectionCatalog } from '../../../src/application/ports/warehouseSourceImport.js';
import { DvtOperationalWorkloadProjector } from '../../../src/application/services/dvtOperationalWorkloadProjector.js';
import { PreviewCanvasTransformRowsUseCase } from '../../../src/application/services/previewCanvasTransformRowsUseCase.js';
import { ResolveAuthorizedExecutableSubgraphService } from '../../../src/application/services/resolveAuthorizedExecutableSubgraph.js';
import { ResolveCanvasTransformProjection } from '../../../src/application/services/resolveCanvasTransformProjection.js';
import { publisherHarness } from '../../fixtures/dvtRepeatedSourcePublisher.js';

import {
  binding,
  connectionRef,
  context,
  fixture,
  node,
  reference,
  scope,
} from './dbtModelProducer.fixtures.js';

function placement(): {
  f: ReturnType<typeof fixture>;
  instance: WorkspaceGraphAuthoringNode;
  draft: WorkspaceGraphAuthoringDraft;
} {
  const f = fixture();
  const definition = { ...node, id: 'definition' };
  const instance = { ...node, id: 'placement', definitionId: definition.id, metadata: undefined };
  const draft: WorkspaceGraphAuthoringDraft = {
    canvas: { id: 'native', kind: 'transformation', title: 'Native Canvas' },
    nodeIds: [instance.id],
    nodePositions: { [instance.id]: { x: 100, y: 80 } },
    nodes: [definition, instance],
    edges: [],
  };
  return { f, instance, draft };
}

function buildConsumer(
  instance: WorkspaceGraphAuthoringNode,
  document: SubstraitDocument
): {
  consumer: WorkspaceGraphAuthoringNode;
  edge: WorkspaceGraphAuthoringDraft['edges'][number];
} {
  const input = createProducerInput({ nodeId: instance.id, name: instance.name, document }, 1);
  const plan = {
    ...document.plan,
    relations: [
      create(PlanRelSchema, {
        relType: { case: 'root', value: { input: input.relation, names: ['client_id'] } },
      }),
    ],
  };
  const semanticPlan = encodeDvtSubstraitPlanV1(plan);
  const consumer = {
    ...node,
    id: 'consumer',
    metadata: {
      transformAuthoring: {
        version: 'v1',
        mode: 'substrait',
        semanticDocument: {
          schemaVersion: DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
          profile: DVT_SUBSTRAIT_PROFILE_REF_V1,
          semanticPlan,
          sidecar: {
            ...document.sidecar,
            semanticPlanSha256: semanticPlan.sha256,
            relations: [input.binding],
            fields: input.fields,
          },
        },
      },
    },
  };
  const edge = {
    id: 'manual-use',
    sourceId: instance.id,
    targetId: consumer.id,
    relation: 'lineage' as const,
  };
  return { consumer, edge };
}

it('samples an independent persisted placement through planner selection and PostgreSQL projection', async () => {
  const { f, instance, draft } = placement();
  const before = JSON.stringify(draft);
  const graphDraftResolver = new ResolveAuthorizedExecutableSubgraphService({
    planner: new PlannerFacade(),
    workspaceGraphDraftStore: {
      read: vi.fn(async () => ({
        schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
        revision: 'saved-revision',
        draftPayload: draft,
      })),
    } as never,
  });
  const previewTransformRows = vi
    .fn<ICanvasTransformDataSampleProbe['previewTransformRows']>()
    .mockResolvedValue({
      columns: [{ name: 'client_id', type: 'text', nullable: true }],
      rows: [{ values: ['C-001'] }],
      truncated: false,
      queriedAt: '2026-11-04T00:00:00.000Z',
      navigation: 'bounded-first-page',
    });
  const getConnection = vi.fn<IWarehouseConnectionCatalog['getConnection']>().mockResolvedValue({
    id: connectionRef.connectionId,
    name: 'Warehouse',
    type: 'postgres',
    database: 'demo',
    credentialRef: 'env:WAREHOUSE',
    sourceObjects: [],
  });
  const useCase = new PreviewCanvasTransformRowsUseCase({
    projection: new ResolveCanvasTransformProjection({
      graphDraftResolver,
      modelProducers: f.resolver,
    }),
    connectionCatalog: { getConnection },
    probe: { previewTransformRows },
  });
  const sample = await useCase.execute(
    { canvasId: 'native', transformNodeId: instance.id, limit: 5 },
    context
  );
  expect(sample).toMatchObject({
    transformNodeId: instance.id,
    draftRevision: 'saved-revision',
    rows: [{ values: ['C-001'] }],
    provenance: {
      sourceRefs: [],
      modelRefs: [{ canvasId: binding.canvasId, uniqueId: reference.uniqueId }],
    },
  });
  expect(previewTransformRows.mock.calls[0]?.[0]).toMatchObject({
    limit: 5,
    sql: expect.stringContaining('FROM raw.client'),
  });
  expect(f.authorize).toHaveBeenCalledWith(
    context.principal,
    { ...context.scope, action: AUTHORIZATION_ACTION.workspaceFilesView },
    context.requestId
  );
  expect(JSON.stringify(draft)).toBe(before);
});
it('publishes the placement only with its selected consuming Model', async () => {
  const { f, instance, draft } = placement();
  const externalProducers = await f.resolver.resolve([{ ...node, id: instance.id }], context);
  const isolated = {
    scope,
    draft,
    selectedNodeIds: [instance.id],
    selectedEdgeIds: [],
    externalProducers,
  };
  const { publisher, publish } = publisherHarness();
  await expect(publisher.publish(isolated)).rejects.toThrow();
  expect(publish).not.toHaveBeenCalled();
  const { consumer, edge } = buildConsumer(instance, externalProducers.get(instance.id)!.document);
  const selected = {
    ...isolated,
    draft: {
      ...draft,
      nodes: [...draft.nodes, consumer],
      nodeIds: [instance.id, consumer.id],
      nodePositions: { ...draft.nodePositions, [consumer.id]: { x: 200, y: 80 } },
      edges: [edge],
    },
    selectedNodeIds: [instance.id, consumer.id],
    selectedEdgeIds: [edge.id],
  };
  const publication = await publisher.publish(selected);
  if (!publication.ok) throw new Error(publication.cause);
  const workload = new DvtOperationalWorkloadProjector().project({
    ...selected,
    canvasId: 'native',
    draftRevision: 'saved-revision',
    targetProjection: publication.value,
  });
  expect(workload).toMatchObject({
    ok: true,
    graphSource: {
      nodes: [
        {
          nodeId: consumer.id,
          stepTypeConfig: {
            executionIntent: 'preview',
            graph: { selectedNodeIds: [consumer.id, instance.id], selectedEdgeIds: [edge.id] },
            connectionRef,
          },
        },
      ],
    },
  });
});
