/** Assemble the protected Model SQL domain queries behind a real Fastify route. */
import type { ModelSqlCompilationRequest } from '@dvt/contracts';
import Fastify, { type FastifyInstance } from 'fastify';
import { onTestFinished, vi, type Mock } from 'vitest';

import type { IAccessDecisionService } from '../../../src/application/ports/accessDecision.js';
import type { ICanvasTransformDataSampleProbe } from '../../../src/application/ports/canvasTransformDataSample.js';
import { AuthorizeCommandScopeService } from '../../../src/application/services/authorizeCommandScopeService.js';
import { CompileCanvasModelSqlQuery } from '../../../src/application/services/compileCanvasModelSqlQuery.js';
import { PrepareCanvasSqlDraftProjection } from '../../../src/application/services/prepareCanvasSqlDraftProjection.js';
import { PreviewCanvasTransformRowsUseCase } from '../../../src/application/services/previewCanvasTransformRowsUseCase.js';
import { registerCanvasModelSqlRoutes } from '../../../src/entrypoints/http/canvasModelSqlRoutes.js';
import {
  modelSqlHarness,
  sqlAuth,
  sqlTarget,
} from '../../application/services/canvasModelSql.fixtures.js';

export const modelSqlScope = 'tenantId=tenant&projectId=project&environmentId=dev';
export const modelSqlPath = `/workspace/graph/canvases/${sqlTarget.canvasId}/transforms/${sqlTarget.transformNodeId}`;
export async function createModelSqlHttpHarness(
  authenticated = true,
  allowed = true
): Promise<
  ReturnType<typeof modelSqlHarness> & {
    app: FastifyInstance;
    logs: string[];
    decide: Mock<IAccessDecisionService['decide']>;
    probe: { previewTransformRows: Mock<ICanvasTransformDataSampleProbe['previewTransformRows']> };
    payload: ModelSqlCompilationRequest;
  }
> {
  const h = modelSqlHarness();
  const context = await h.query.execute(sqlTarget, sqlAuth);
  const compilation = new CompileCanvasModelSqlQuery(h.query);
  const probe = {
    previewTransformRows: vi.fn(async () => ({
      columns: [{ name: 'country', type: 'text', nullable: true }],
      rows: [{ values: ['ES'] }],
      truncated: false,
      queriedAt: '2026-11-17T00:00:00.000Z',
      navigation: 'bounded-first-page' as const,
    })),
  };
  const rows = new PreviewCanvasTransformRowsUseCase({
    projection: h.projection,
    sqlDraftProjection: new PrepareCanvasSqlDraftProjection(compilation),
    probe,
    connectionCatalog: {
      getConnection: vi.fn(async () => ({
        id: 'test',
        name: 'test',
        type: 'postgres' as const,
        database: 'test',
        credentialRef: 'test',
        sourceObjects: [],
      })),
    },
  });
  const decide = vi.fn<IAccessDecisionService['decide']>(async (_principal, requested) =>
    allowed
      ? { ok: true as const, approvedScope: requested }
      : { ok: false as const, reason: 'ENVIRONMENT_NOT_GRANTED' as const }
  );
  const authorizer = new AuthorizeCommandScopeService(
    { decide, decideMany: async () => [] },
    { record: vi.fn() },
    () => new Date('2026-11-17')
  );
  const logs: string[] = [];
  const app = Fastify({
    logger: {
      level: 'warn',
      stream: {
        write: (line) => {
          logs.push(line);
        },
      },
    },
  });
  onTestFinished(() => app.close());
  registerCanvasModelSqlRoutes(app, {
    authenticator: {
      authenticateBearerToken: async () =>
        authenticated
          ? { ok: true, principal: sqlAuth.principal }
          : { ok: false, code: 'MISSING_TOKEN' },
    },
    authorizer,
    context: h.query,
    compilation,
    rows,
    rateLimit: { max: 100, timeWindow: 60_000 },
  });
  return {
    ...h,
    app,
    logs,
    decide,
    probe,
    payload: {
      ...sqlTarget,
      draftRevision: context.draftRevision,
      contextSha256: context.contextSha256,
      sql: 'SELECT country FROM client',
    },
  };
}
