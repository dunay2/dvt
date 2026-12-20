/** Compose the real protected projection and SQL presentation over the existing external-producer fixture. */
import { URL } from 'node:url';

import {
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  TransformSqlProjectionRequestSchema,
  type TransformSqlProjectionRequest,
} from '@dvt/contracts';
import { PlannerFacade } from '@dvt/planner';
import { projectExternalProducerAst, type PostgresAstNode } from '@dvt/postgres-projection';

import {
  buildEnvironmentAccessScope,
  AUTHORIZATION_ACTION,
} from '../../../src/application/ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../../../src/application/ports/authContract.js';
import type { IWarehouseConnectionCatalog } from '../../../src/application/ports/warehouseSourceImport.js';
import { ProjectCanvasSqlPresentation } from '../../../src/application/services/projectCanvasSqlPresentation.js';
import { ProjectCanvasTransformSqlQuery } from '../../../src/application/services/projectCanvasTransformSqlQuery.js';
import { ResolveAuthorizedExecutableSubgraphService } from '../../../src/application/services/resolveAuthorizedExecutableSubgraph.js';
import { ResolveCanvasTransformProjection } from '../../../src/application/services/resolveCanvasTransformProjection.js';
import { ValidatePostgresTransformSqlUseCase } from '../../../src/application/services/validatePostgresTransformSqlUseCase.js';
import { TenantId, ProjectId, EnvironmentId } from '../../../src/domain/auth/types.js';
import { PostgresSqlPresentationEvidenceReader } from '../../../src/infrastructure/warehouseSourceImport/PostgresSqlPresentationEvidenceReader.js';
import { WorkspacePostgresTransformSqlValidator } from '../../../src/infrastructure/warehouseSourceImport/WorkspacePostgresTransformSqlValidator.js';
import { buildDbtInputPreviewFixture } from '../../fixtures/dvtDbtInputPreviewFixture.js';

type DraftFixture = ReturnType<typeof buildDbtInputPreviewFixture>;

export function presentationFixture(
  databaseUrl: string,
  compiledAst?: PostgresAstNode
): DraftFixture &
  Readonly<{
    query: ProjectCanvasTransformSqlQuery;
    presentation: ProjectCanvasSqlPresentation;
    reader: PostgresSqlPresentationEvidenceReader;
    catalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>;
    validator: ValidatePostgresTransformSqlUseCase;
    context: AuthorizedExecutionContext;
    request: TransformSqlProjectionRequest;
  }> {
  const fixture = buildDbtInputPreviewFixture();
  const producers = externalProducers(fixture.externalProducers, compiledAst);
  const context = presentationContext();
  const { reader, presentation, catalog, validator } = nativePresentation(databaseUrl, context);
  const query = new ProjectCanvasTransformSqlQuery({
    presentation,
    projection: fixtureProjection(fixture.draft, producers),
  });
  return {
    ...fixture,
    externalProducers: producers,
    query,
    presentation,
    reader,
    catalog,
    validator,
    context,
    request: TransformSqlProjectionRequestSchema.parse({
      canvasId: fixture.draft.activeCanvasId ?? fixture.draft.canvas.id,
      transformNodeId: fixture.targetId,
      semanticPlanSha256: fixture.semanticPlanSha256,
    }),
  };
}

function externalProducers(
  producers: DraftFixture['externalProducers'],
  compiledAst: PostgresAstNode | undefined
): DraftFixture['externalProducers'] {
  if (compiledAst === undefined) return producers;
  return new Map(
    [...producers].map(([id, producer]) => [
      id,
      { ...producer, projection: projectExternalProducerAst(producer.document, compiledAst) },
    ])
  );
}

function presentationContext(): AuthorizedExecutionContext {
  return {
    principal: { principalId: 'proof' } as AuthorizedExecutionContext['principal'],
    scope: buildEnvironmentAccessScope(
      TenantId.unsafe('tenant'),
      ProjectId.unsafe('project'),
      EnvironmentId.unsafe('dev')
    ),
    action: AUTHORIZATION_ACTION.workspaceGraphDraftView,
    requestId: 'sql-proof',
    authorizedAt: new Date(),
  };
}

function nativePresentation(
  databaseUrl: string,
  context: AuthorizedExecutionContext
): {
  reader: PostgresSqlPresentationEvidenceReader;
  catalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>;
  validator: ValidatePostgresTransformSqlUseCase;
  presentation: ProjectCanvasSqlPresentation;
} {
  const credentialResolver = {
    resolveCredential: async (ref: string) => (ref === 'proof-credential' ? databaseUrl : null),
  };
  const catalog = {
    getConnection: async () => ({
      id: 'local-postgres-proof',
      type: 'postgres' as const,
      name: 'Proof',
      database: new URL(databaseUrl).pathname.slice(1),
      credentialRef: 'proof-credential',
      sourceObjects: [],
    }),
  };
  const reader = new PostgresSqlPresentationEvidenceReader({ credentialResolver });
  const validator = new ValidatePostgresTransformSqlUseCase({
    catalog,
    semanticValidator: new WorkspacePostgresTransformSqlValidator({ credentialResolver }),
  });
  const presentation = new ProjectCanvasSqlPresentation({
    catalog,
    reader,
    authorizer: {
      authorize: async (_principal, requested) => ({
        ok: true as const,
        context: { ...context, action: requested.action },
      }),
    },
    validator,
  });
  return { reader, presentation, catalog, validator };
}

export function fixtureProjection(
  draft: DraftFixture['draft'],
  producers: DraftFixture['externalProducers']
): ResolveCanvasTransformProjection {
  return new ResolveCanvasTransformProjection({
    graphDraftResolver: new ResolveAuthorizedExecutableSubgraphService({
      planner: new PlannerFacade(),
      workspaceGraphDraftStore: {
        read: async () => ({
          schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
          revision: 'proof-revision',
          draftPayload: draft,
        }),
      } as never,
    }),
    modelProducers: { resolve: async () => producers },
  });
}
