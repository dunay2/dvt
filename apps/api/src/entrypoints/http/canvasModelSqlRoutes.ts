/** Adapt the protected Model SQL context, compilation and draft-row queries to HTTP. */
import {
  ModelSqlCompilationRequestSchema,
  ModelSqlTargetSchema,
  TransformSqlDraftDataSampleRequestSchema,
  type ModelSqlTarget,
} from '@dvt/contracts';
import type { FastifyInstance, FastifyReply } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import type { AuthorizedExecutionContext, IAuthenticator } from '../../application/ports/auth.js';
import type { ICanvasModelSqlContextQuery } from '../../application/ports/canvasModelSql.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';
import type { CompileCanvasModelSqlQuery } from '../../application/services/compileCanvasModelSqlQuery.js';
import type { PreviewCanvasTransformRowsUseCase } from '../../application/services/previewCanvasTransformRowsUseCase.js';

import { authorizeExecutionScope } from './authorizeExecutionScope.js';
import { respondModelSqlError, sendModelSqlHttpResponse } from './canvasModelSqlHttpErrors.js';
import { extractBearerToken } from './extractBearerToken.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import {
  parseRequiredEnvironmentScope,
  type EnvironmentScopeQuery,
} from './routeParserPrimitives.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type ModelSqlServices = Readonly<{
  authenticator: IAuthenticator;
  authorizer: AuthorizeCommandScopeService;
  context: Pick<ICanvasModelSqlContextQuery, 'execute'>;
  compilation: Pick<CompileCanvasModelSqlQuery, 'execute'>;
  rows: Pick<PreviewCanvasTransformRowsUseCase, 'executeSqlDraft'>;
  rateLimit: Readonly<{ max: number; timeWindow: number }>;
}>;

const sqlRoutes = [
  { mode: 'context', method: 'GET', url: RUNTIME_ROUTE_PATH.canvasModelSqlContext },
  { mode: 'compile', method: 'POST', url: RUNTIME_ROUTE_PATH.canvasModelSqlCompilation },
  { mode: 'rows', method: 'POST', url: RUNTIME_ROUTE_PATH.canvasTransformDataSample },
] as const;
const scopeKeys = new Set(['tenantId', 'projectId', 'environmentId']);

function modelSqlScope(query: EnvironmentScopeQuery) {
  if (Object.keys(query).some((key) => !scopeKeys.has(key))) return null;
  const scope = parseRequiredEnvironmentScope(query);
  return scope.ok ? scope.value : null;
}

function invalidRequest(reply: FastifyReply) {
  return reply.code(400).send({
    error: {
      type: 'bad_request',
      reason: HTTP_ERROR_REASON.invalidModelSqlRequest,
      details: { requestId: reply.request.id },
    },
  });
}

function readQueryBody<T extends ModelSqlTarget>(
  schema: { safeParse(body: unknown): { success: true; data: T } | { success: false } },
  body: unknown,
  target: ModelSqlTarget
) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) return undefined;
  const input = parsed.data;
  if (input.canvasId !== target.canvasId || input.transformNodeId !== target.transformNodeId)
    return undefined;
  return input;
}

async function serveModelSqlQuery(
  mode: (typeof sqlRoutes)[number]['mode'],
  deps: ModelSqlServices,
  target: ModelSqlTarget,
  context: AuthorizedExecutionContext,
  body: unknown,
  reply: FastifyReply
) {
  if (mode === 'context') return reply.send(await deps.context.execute(target, context));
  if (mode === 'rows') {
    const input = readQueryBody(TransformSqlDraftDataSampleRequestSchema, body, target);
    return input
      ? reply.send(await deps.rows.executeSqlDraft(input, context))
      : invalidRequest(reply);
  }
  const input = readQueryBody(ModelSqlCompilationRequestSchema, body, target);
  return input ? reply.send(await deps.compilation.execute(input, context)) : invalidRequest(reply);
}

export function registerCanvasModelSqlRoutes(app: FastifyInstance, deps: ModelSqlServices) {
  for (const route of sqlRoutes) {
    app.route<{ Params: ModelSqlTarget; Querystring: EnvironmentScopeQuery; Body: unknown }>({
      method: route.method,
      url: route.url,
      config: { rateLimit: deps.rateLimit },
      bodyLimit: 300_000,
      handler: async (request, reply) => {
        const scope = modelSqlScope(request.query);
        const target = ModelSqlTargetSchema.safeParse(request.params);
        if (!scope || !target.success) return invalidRequest(reply);
        const authorized = await authorizeExecutionScope({
          authenticator: deps.authenticator,
          authorizer: deps.authorizer,
          token: extractBearerToken(request.headers.authorization),
          requestId: request.id,
          requestedScope: { ...scope, action: AUTHORIZATION_ACTION.workspaceGraphDraftView },
        });
        if (!authorized.ok) return sendModelSqlHttpResponse(reply, authorized.response);
        try {
          return await serveModelSqlQuery(
            route.mode,
            deps,
            target.data,
            authorized.context,
            request.body,
            reply
          );
        } catch (error) {
          return respondModelSqlError(reply, error);
        }
      },
    });
  }
}
