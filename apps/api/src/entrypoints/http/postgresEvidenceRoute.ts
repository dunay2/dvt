/** Authenticate the scoped PostgreSQL inspection routes and translate their public failures once. */
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import type { IAuthenticator } from '../../application/ports/auth.js';
import type { AuthorizedExecutionContext } from '../../application/ports/authContract.js';
import { ExperimentUnavailable } from '../../application/ports/canvasPostgresExperiment.js';
import { CanvasPlanUnavailable } from '../../application/ports/canvasPostgresPlanStore.js';
import { CanvasTransformProjectionUnavailableError } from '../../application/ports/canvasTransformSql.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';

import { authorizeExecutionScope } from './authorizeExecutionScope.js';
import { extractBearerToken } from './extractBearerToken.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';
import {
  parseRequiredEnvironmentScope,
  type EnvironmentScopeQuery,
} from './routeParserPrimitives.js';

export type PostgresEvidenceAuth = Readonly<{
  authenticator: IAuthenticator;
  authorizer: AuthorizeCommandScopeService;

  rateLimit: Readonly<{ max: number; timeWindow: number }>;
}>;
type Route = {
  Params: { canvasId: string; transformNodeId: string };
  Querystring: EnvironmentScopeQuery;
};
export type EvidenceRequest = FastifyRequest<Route>;
export function registerPostgresEvidenceRoute<Input extends object>(
  app: FastifyInstance,
  deps: PostgresEvidenceAuth,
  route: Readonly<{
    url: string;
    parse(request: EvidenceRequest): Input | null;
    execute(input: Input, context: AuthorizedExecutionContext): Promise<unknown>;
    unavailable: 'history_unavailable' | 'storage_unavailable';
  }>
): void {
  app.route<Route>({
    method: ['GET', 'POST'],
    url: route.url,
    config: { rateLimit: deps.rateLimit },
    async handler(request, reply) {
      reply.header('Cache-Control', 'private, no-store');
      const scope = parseRequiredEnvironmentScope(request.query);
      const input = route.parse(request);
      if (!scope.ok || !input) {
        httpErrorTranslation.respond(
          reply,
          httpErrorTranslation.parse.issue(
            badRequestIssue(HTTP_ERROR_REASON.invalidTransformSqlProjectionRequest, {
              target: 'query',
            })
          )
        );
        return;
      }
      const authorized = await authorizeExecutionScope({
        authenticator: deps.authenticator,
        authorizer: deps.authorizer,
        token: extractBearerToken(request.headers.authorization),
        requestId: request.id,
        requestedScope: { ...scope.value, action: AUTHORIZATION_ACTION.workspaceGraphDraftView },
      });
      if (!authorized.ok) {
        httpErrorTranslation.respond(reply, authorized.response);
        return;
      }
      try {
        const result = await route.execute(input, authorized.context);
        reply.code(200).send(result);
      } catch (error) {
        evidenceFailure(reply, error, route.unavailable);
      }
    },
  });
}

function evidenceFailure(
  reply: FastifyReply,
  error: unknown,
  unavailable: 'history_unavailable' | 'storage_unavailable'
): void {
  const reason =
    error instanceof ExperimentUnavailable ||
    error instanceof CanvasPlanUnavailable ||
    error instanceof CanvasTransformProjectionUnavailableError
      ? error.reason
      : unavailable;
  const [status, type, code] = failureResponse[reason];
  reply.code(status).send({ error: { type, reason: code } });
}

const denied = [403, 'forbidden', HTTP_ERROR_REASON.transformSqlProjectionAccessDenied] as const;
const stale = [409, 'conflict', HTTP_ERROR_REASON.transformSqlProjectionStale] as const;
const rejected = [
  422,
  'unprocessable_entity',
  HTTP_ERROR_REASON.transformSqlProjectionFailed,
] as const;
const failureResponse = {
  variant_unavailable: [
    422,
    'unprocessable_entity',
    HTTP_ERROR_REASON.postgresExperimentVariantUnavailable,
  ],
  storage_unavailable: [
    503,
    'service_unavailable',
    HTTP_ERROR_REASON.postgresExperimentUnavailable,
  ],
  artifact_unavailable: [
    503,
    'service_unavailable',
    HTTP_ERROR_REASON.postgresExperimentArtifactUnavailable,
  ],
  file_access_denied: denied,
  access_denied: denied,
  canvas_changed: stale,
  binding_changed: stale,
  request_conflict: stale,
  selection_unavailable: rejected,
  relation_outside_output_plan: rejected,
  projection_unsupported: rejected,
  planner_unavailable: [503, 'service_unavailable', HTTP_ERROR_REASON.postgresPlanUnavailable],
  history_unavailable: [
    503,
    'service_unavailable',
    HTTP_ERROR_REASON.postgresPlanHistoryUnavailable,
  ],
} as const;
