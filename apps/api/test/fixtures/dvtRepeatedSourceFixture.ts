/** Protected physical dependency plus a canonical document with two logical uses. */
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';

import {
  JoinRel_JoinType,
  type JoinRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  decodeDvtSubstraitPlanV1,
  DvtSubstraitSemanticDocumentV1Schema,
  encodeDvtSubstraitPlanV1,
  type DvtSubstraitSemanticDocumentV1,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';

import type { DvtPostgresTargetProjectionPublishInput } from '../../src/application/services/dvtPostgresTargetProjectionPublisher.js';
import {
  locateLogicalSource,
  readConnectedSourceRef,
} from '../../src/application/services/warehouseLogicalSource.js';
import { rebindDraft } from '../../src/application/services/warehouseSourceRebindLineage.js';

import { buildDvtTerminalTransformPreviewDraft } from './workspaceGraphDraftFixture.js';

function retainedOrdinals(joinType: JoinRel_JoinType): number[] {
  if (joinType === JoinRel_JoinType.LEFT_SEMI || joinType === JoinRel_JoinType.LEFT_ANTI)
    return [0, 1];
  if (joinType === JoinRel_JoinType.RIGHT_SEMI || joinType === JoinRel_JoinType.RIGHT_ANTI)
    return [2, 3];
  return [0, 1, 2, 3];
}

function repeatedDocument(joinType: JoinRel_JoinType): DvtSubstraitSemanticDocumentV1 {
  const document = DvtSubstraitSemanticDocumentV1Schema.parse(
    JSON.parse(
      readFileSync(
        new URL(
          '../../../../packages/@dvt/postgres-projection/test/fixtures/repeated-source-document.json',
          import.meta.url
        ),
        'utf8'
      )
    )
  );
  const plan = decodeDvtSubstraitPlanV1(document);
  const retained = retainedOrdinals(joinType);
  configureJoin(plan, joinType, retained);
  const semanticPlan = encodeDvtSubstraitPlanV1(plan);
  retainJoinFields(document, retained);
  return {
    ...document,
    semanticPlan,
    sidecar: { ...document.sidecar, semanticPlanSha256: semanticPlan.sha256 },
  };
}

function configureJoin(
  plan: ReturnType<typeof decodeDvtSubstraitPlanV1>,
  joinType: JoinRel_JoinType,
  retained: readonly number[]
): void {
  const root = plan.relations[0]!.relType;
  if (root.case !== 'root' || root.value.input?.relType.case !== 'join')
    throw new Error('Expected canonical JOIN');
  const join = root.value.input.relType.value;
  join.type = joinType;
  updateJoinMapping(join, retained);
  const { names } = root.value;
  root.value.names = retained.map((index) => names[index]!);
}

function updateJoinMapping(join: JoinRel, retained: readonly number[]): void {
  if (join.common?.emitKind.case !== 'emit') throw new Error('Expected canonical emit');
  join.common.emitKind.value.outputMapping = Array.from(retained.keys());
}

function retainJoinFields(
  { sidecar }: DvtSubstraitSemanticDocumentV1,
  retained: readonly number[]
): void {
  sidecar.fields = sidecar.fields.flatMap((field) => {
    if (field.relationId !== sidecar.relations[2]!.relationId) return [field];
    const ordinal = retained.indexOf(field.outputOrdinal);
    return ordinal < 0 ? [] : [{ ...field, outputOrdinal: ordinal }];
  });
}

export function buildDvtRepeatedSourceDraft(
  joinType = JoinRel_JoinType.LEFT
): WorkspaceGraphAuthoringDraft {
  const base = buildDvtTerminalTransformPreviewDraft();
  const semanticDocument = repeatedDocument(joinType);
  return {
    ...base,
    nodes: [
      {
        ...base.nodes[0]!,
        name: 'Records',
        metadata: {
          schema: 'raw',
          tableName: 'records',
          connectedSourceRef: semanticDocument.sidecar.relations[0]!.sourceRef,
          columns: [
            { name: 'id', type: 'text' },
            { name: 'parent_id', type: 'text' },
          ],
        },
      },
      {
        ...base.nodes[1]!,
        name: 'Related records',
        metadata: { transformAuthoring: { version: 'v1', mode: 'substrait', semanticDocument } },
      },
    ],
  };
}

export function repeatedSourceInput(
  draft = buildDvtRepeatedSourceDraft()
): DvtPostgresTargetProjectionPublishInput {
  return {
    scope: { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'env-a' },
    draft,
    selectedNodeIds: draft.nodeIds,
    selectedEdgeIds: draft.edges.map((edge) => edge.id),
  };
}

export function reboundOrders(
  original = buildDvtTerminalTransformPreviewDraft()
): WorkspaceGraphAuthoringDraft {
  const draft = globalThis.structuredClone(original);
  const located = locateLogicalSource(draft, 'source-orders');
  const currentRef = readConnectedSourceRef(located.node);
  const columns = located.node.metadata!.columns as { name: string; type: string }[];
  const complete = columns.map((column) => ({ ...column, nullable: true }));
  located.node.metadata!.columns = complete;
  const objectId = 'relation/analytics/recovery/orders_v2';
  return rebindDraft({
    draft,
    located,
    currentRef,
    nextRef: { ...currentRef, sourceObjectId: objectId },
    connectionName: 'warehouse',
    databaseUser: 'reader',
    targetObject: {
      objectId,
      displayName: 'orders_v2',
      columns: complete,
      locator: {
        kind: 'relation',
        catalog: 'analytics',
        schema: 'recovery',
        name: 'orders_v2',
        relationType: 'table',
      },
      metricEvidence: {
        observedAt: '2026-09-06T08:00:00.000Z',
        observationScope: { kind: 'snapshot' },
        rowCount: { value: 2, provenance: 'measured', method: 'data-scan', confidence: 'exact' },
        byteSize: {
          value: 8,
          provenance: 'measured',
          method: 'data-scan',
          confidence: 'exact',
          basis: 'logical-payload',
        },
      },
    },
  });
}
