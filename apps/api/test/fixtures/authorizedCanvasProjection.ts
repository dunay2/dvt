import {
  DvtTransformAuthoringAuthorityV1Schema,
  TransformSqlProjectionRequestSchema,
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  type TransformSqlProjectionRequest,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { PlannerFacade } from '@dvt/planner';
import { vi, type Mock } from 'vitest';

import {
  AUTHORIZATION_ACTION,
  buildEnvironmentAccessScope,
} from '../../src/application/ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../../src/application/ports/authContract.js';
import type { IDbtModelProducerResolver } from '../../src/application/ports/dbtModelProducer.js';
import { ProjectCanvasTransformSqlQuery } from '../../src/application/services/projectCanvasTransformSqlQuery.js';
import { ResolveAuthorizedExecutableSubgraphService } from '../../src/application/services/resolveAuthorizedExecutableSubgraph.js';
import { ResolveCanvasTransformProjection } from '../../src/application/services/resolveCanvasTransformProjection.js';
import { TenantId, ProjectId, EnvironmentId } from '../../src/domain/auth/types.js';

import { buildDvtJoinPreviewDraft } from './dvtJoinPreviewFixture.js';
export const context: AuthorizedExecutionContext = {
  principal: {
    principalId: 'user',
    subjectId: 'user',
    issuer: 'test',
    audience: 'test',
    principalType: 'user',
    expiresAt: new Date('2030-01-01T00:00:00Z'),
    rawScopes: [],
    assertedTenantIds: ['tenant'],
    assertedProjectIds: ['project'],
  },
  scope: buildEnvironmentAccessScope(
    TenantId.unsafe('tenant'),
    ProjectId.unsafe('project'),
    EnvironmentId.unsafe('dev')
  ),
  action: AUTHORIZATION_ACTION.workspaceGraphDraftView,
  requestId: 'sql-request',
  authorizedAt: new Date('2026-11-08T00:00:00Z'),
};

export function harness(
  draft: WorkspaceGraphAuthoringDraft,
  modelProducers?: IDbtModelProducerResolver,
  targetId = 'transform-orders'
): Readonly<{
  projection: ResolveCanvasTransformProjection;
  query: ProjectCanvasTransformSqlQuery;
  read: Mock<
    () => Promise<{
      scope: { tenantId: string; projectId: string; environmentId: string };
      updatedAt: string;
      schemaVersion: typeof WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION;
      revision: string;
      draftPayload: WorkspaceGraphAuthoringDraft;
    }>
  >;
  request: TransformSqlProjectionRequest;
}> {
  const read = vi.fn(
    async () =>
      ({
        schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
        revision: 'saved-revision',
        scope: { tenantId: 'tenant', projectId: 'project', environmentId: 'dev' },
        updatedAt: '2026-11-08T00:00:00Z',
        draftPayload: draft,
      }) as const
  );
  const graphDraftResolver = new ResolveAuthorizedExecutableSubgraphService({
    planner: new PlannerFacade(),
    workspaceGraphDraftStore: { read } as never,
  });
  const projection = new ResolveCanvasTransformProjection({
    graphDraftResolver,
    ...(modelProducers == null ? {} : { modelProducers }),
  });
  const query = new ProjectCanvasTransformSqlQuery({
    projection,
    presentation: { execute: vi.fn() },
  });
  const transform = draft.nodes.find((node) => node.id === targetId)!;
  const semanticPlanSha256 = DvtTransformAuthoringAuthorityV1Schema.parse(
    transform.metadata?.transformAuthoring
  ).semanticDocument.semanticPlan.sha256;
  return {
    projection,
    query,
    read,
    request: TransformSqlProjectionRequestSchema.parse({
      canvasId: draft.activeCanvasId ?? draft.canvas.id,
      transformNodeId: transform.id,
      semanticPlanSha256,
    }),
  };
}

export function draftFixture(): WorkspaceGraphAuthoringDraft {
  return {
    ...buildDvtJoinPreviewDraft(2),
    canvas: { id: 'canvas-joins', kind: 'transformation', title: 'Joins' },
  };
}
