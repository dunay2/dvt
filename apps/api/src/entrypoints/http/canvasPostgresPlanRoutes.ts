/** Protect immutable target plan observations independently of the read-only SQL route. */
import { CanvasPostgresPlanSubjectSchema, RecordCanvasPostgresPlanSchema } from '@dvt/contracts';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import type { IAuthenticator } from '../../application/ports/auth.js';
import { CanvasPlanUnavailable } from '../../application/ports/canvasPostgresPlanStore.js';
import { CanvasTransformProjectionUnavailableError } from '../../application/ports/canvasTransformSql.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';
import type { CanvasPostgresPlanEvidenceService } from '../../application/services/canvasPostgresPlanEvidence.js';

import { authorizeExecutionScope } from './authorizeExecutionScope.js';
import { extractBearerToken } from './extractBearerToken.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';
import {
  parseRequiredEnvironmentScope,
  type EnvironmentScopeQuery,
} from './routeParserPrimitives.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type Dependencies = Readonly<{
  authenticator: IAuthenticator;
  authorizer: AuthorizeCommandScopeService;
  plans: Pick<CanvasPostgresPlanEvidenceService, 'record' | 'list'>;
  rateLimit: Readonly<{ max: number; timeWindow: number }>;
}>;
type Route = {
  Params: { canvasId: string; transformNodeId: string };
  Querystring: EnvironmentScopeQuery;
};
const coordinates = { canvasId: true, transformNodeId: true } as const;
const path = CanvasPostgresPlanSubjectSchema.pick(coordinates);
const write = RecordCanvasPostgresPlanSchema.omit(coordinates);
const read = CanvasPostgresPlanSubjectSchema.omit(coordinates);

function parsePlanRequest(request: FastifyRequest<Route>) {
  const ids = path.safeParse(request.params);
  if (!ids.success) return null;
  const { tenantId, projectId, environmentId, ...params } = request.query;
  if (request.method === 'POST') {
    const body = write.safeParse(request.body);
    if (!body.success || Object.keys(params).length > 0) return null;
    return { ...ids.data, ...body.data };
  }
  const query = read.safeParse(params);
  return query.success ? { ...ids.data, ...query.data } : null;
}

export function registerCanvasPostgresPlanRoutes(app: FastifyInstance, deps: Dependencies): void {
  app.route<Route>({
    method: ['GET', 'POST'],
    url: RUNTIME_ROUTE_PATH.canvasPostgresPlans,
    config: { rateLimit: deps.rateLimit },
    async handler(request, reply) {
      reply.header('Cache-Control', 'private, no-store');
      const scope = parseRequiredEnvironmentScope(request.query);
      const input = parsePlanRequest(request);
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
        const result =
          'requestId' in input
            ? await deps.plans.record(
                RecordCanvasPostgresPlanSchema.parse(input),
                authorized.context
              )
            : await deps.plans.list(input, authorized.context);
        reply.code(200).send(result);
      } catch (error) {
        planFailure(reply, error);
      }
    },
  });
}

function planFailure(reply: FastifyReply, error: unknown): void {
  const reason =
    error instanceof CanvasPlanUnavailable ||
    error instanceof CanvasTransformProjectionUnavailableError
      ? error.reason
      : 'history_unavailable';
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
