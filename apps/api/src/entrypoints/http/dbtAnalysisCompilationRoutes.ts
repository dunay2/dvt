/** Transport the read-only analysis query through the protected file authority. */
import { DbtCompileAnalysisRequestSchema } from '@dvt/contracts';
import type { FastifyInstance } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import {
  DbtProjectFileAuthorityRequiredError,
  DbtProjectImportProjectionError,
} from '../../application/ports/dbtProjectImport.js';
import {
  DbtAnalysisCompilationError,
  type CompileDbtAnalysis,
} from '../../application/services/dbt/CompileDbtAnalysis.js';

import {
  authorizeScopedDbtProjectFiles,
  type DbtProjectFileRouteAuthDeps,
  type DbtProjectFileScopeQuery,
} from './dbtProjectFileRouteAuthorization.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type Dependencies = DbtProjectFileRouteAuthDeps &
  Readonly<{
    query: Pick<CompileDbtAnalysis, 'execute'>;
    rateLimit: Readonly<{ max: number; timeWindow: number }>;
  }>;

const failures = {
  stale: { status: 409, type: 'conflict', reason: HTTP_ERROR_REASON.dbtAnalysisStale },
  invalid: {
    status: 422,
    type: 'unprocessable_entity',
    reason: HTTP_ERROR_REASON.dbtAnalysisInvalid,
  },
  unavailable: {
    status: 503,
    type: 'service_unavailable',
    reason: HTTP_ERROR_REASON.dbtAnalysisUnavailable,
  },
} as const;

function failure(error: unknown) {
  if (error instanceof DbtAnalysisCompilationError) return failures[error.reason];
  if (
    error instanceof DbtProjectFileAuthorityRequiredError ||
    error instanceof DbtProjectImportProjectionError
  )
    return failures.stale;
  return failures.unavailable;
}

export function registerDbtAnalysisCompilationRoutes(
  app: FastifyInstance,
  deps: Dependencies
): void {
  app.post<{ Querystring: DbtProjectFileScopeQuery }>(
    RUNTIME_ROUTE_PATH.dbtCompileAnalysis,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      reply.header('Cache-Control', 'no-store');
      const access = await authorizeScopedDbtProjectFiles(
        request,
        reply,
        deps,
        AUTHORIZATION_ACTION.workspaceFilesView
      );
      if (!access) return;
      const parsed = DbtCompileAnalysisRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        httpErrorTranslation.respond(
          reply,
          httpErrorTranslation.parse.issue(
            badRequestIssue(HTTP_ERROR_REASON.invalidDbtCompileAnalysisRequest, { target: 'body' })
          )
        );
        return;
      }
      try {
        const result = await deps.query.execute({ scope: access.scope, request: parsed.data });
        reply.code(200).send(result);
      } catch (error) {
        const { status, type, reason } = failure(error);
        reply.code(status).send({ error: { type, reason } });
      }
    }
  );
}
