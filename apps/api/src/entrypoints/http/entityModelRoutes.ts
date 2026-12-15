/** Translate the protected Entity Model read and explicit acceptance into HTTP. */
import { AcceptEntityIdentitySchema } from '@dvt/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import type { IAuthenticator } from '../../application/ports/auth.js';
import type { AuthorizeWorkspaceGraphDraftCapabilityService } from '../../application/services/authorizeWorkspaceGraphDraftCapabilityService.js';
import type { EntityModelService } from '../../application/services/entityModelService.js';

import { authenticateHttpBearerRequest } from './httpBearerAuthentication.js';
import {
  createHttpErrorResponse,
  HTTP_ERROR_TYPE,
  sendHttpResponse,
  type HttpErrorType,
} from './httpErrorContract.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import {
  parseRequiredEnvironmentScope,
  type EnvironmentScopeQuery,
} from './routeParserPrimitives.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type Dependencies = Readonly<{
  authenticator: IAuthenticator;
  access: Pick<AuthorizeWorkspaceGraphDraftCapabilityService, 'authorize'>;
  model: Pick<EntityModelService, 'get' | 'accept'>;
  rateLimit: { max: number; timeWindow: number };
}>;
type Route = { Querystring: EnvironmentScopeQuery };

async function authorize(deps: Dependencies, request: FastifyRequest<Route>, reply: FastifyReply) {
  reply.header('Cache-Control', 'no-store');
  const principal = await authenticateHttpBearerRequest(request, reply, deps.authenticator);
  if (!principal) return;
  const scope = parseRequiredEnvironmentScope(request.query);
  if (!scope.ok) {
    sendHttpResponse(reply, httpErrorTranslation.parse.issue(scope.issue));
    return;
  }
  return deps.access.authorize({ principal, requestId: request.id, requestedScope: scope.value });
}

function reject(reply: FastifyReply, type: HttpErrorType, reason: string): void {
  sendHttpResponse(reply, createHttpErrorResponse({ type, reason }));
}

export function registerEntityModelRoutes(app: FastifyInstance, deps: Dependencies): void {
  const options = { config: { rateLimit: deps.rateLimit } };
  app.get<Route>(RUNTIME_ROUTE_PATH.entities, options, async (request, reply) => {
    const access = await authorize(deps, request, reply);
    if (!access) return;
    const model = await deps.model.get(access);
    if (!model) return reject(reply, HTTP_ERROR_TYPE.forbidden, 'entity_access_denied');
    reply.send(model);
  });
  app.post<Route>(RUNTIME_ROUTE_PATH.entities, options, async (request, reply) => {
    const access = await authorize(deps, request, reply);
    if (!access) return;
    const parsed = AcceptEntityIdentitySchema.safeParse(request.body);
    if (!parsed.success)
      return reject(reply, HTTP_ERROR_TYPE.badRequest, 'invalid_entity_identity');
    const result = await deps.model.accept(access, parsed.data);
    if (result === 'forbidden')
      return reject(reply, HTTP_ERROR_TYPE.forbidden, 'entity_access_denied');
    if (!result) return reject(reply, HTTP_ERROR_TYPE.conflict, 'entity_revision_conflict');
    reply.send(result);
  });
}
