/**
 * Owned concern: preview-plan HTTP route composition over the shared
 * plan-route executor and response-translation seam.
 */
import type { FastifyReply, FastifyRequest } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import type { PreviewPlanUseCase } from '../../application/services/PreviewPlanUseCase.js';

import { createPlanRouteHandler } from './executePlanRouteFacade.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import {
  createAuthorizedPlanRouteRequestResolver,
  type PlanRouteAuthorizationResolverDeps,
} from './planRouteRequestResolver.js';
import { parsePreviewPlanBody, type ParsedPreviewPlanRequest } from './previewPlanRouteParser.js';
import {
  mapPreviewPlanInternalError,
  mapPreviewPlanUseCaseResult,
} from './previewPlanRouteResponseMapper.js';

type PreviewPlanRouteDeps = PlanRouteAuthorizationResolverDeps & {
  readonly useCase: Pick<PreviewPlanUseCase, 'execute'>;
};

const resolvePreviewPlanRouteRequest = createAuthorizedPlanRouteRequestResolver<
  PreviewPlanRouteDeps,
  ParsedPreviewPlanRequest
>({
  parseRequestBody: parsePreviewPlanBody,
});

async function resolvePreviewAccess(
  request: FastifyRequest<{ Body: unknown }>,
  deps: PreviewPlanRouteDeps
): ReturnType<typeof resolvePreviewPlanRouteRequest> {
  const resolved = await resolvePreviewPlanRouteRequest(request, deps);
  if (!resolved.ok) return resolved;
  const { contractRequest } = resolved.parsedRequest;
  if (!contractRequest.graphSource || !contractRequest.inspectDbtModel) return resolved;
  const { scope, principal } = resolved.context;
  if (scope.resource !== 'environment') {
    return { ok: false, response: httpErrorTranslation.auth.unauthorized('ACTION_NOT_GRANTED') };
  }
  const access = await deps.authorizer.authorizeMany(
    principal,
    [
      { ...scope, action: AUTHORIZATION_ACTION.workspaceGraphDraftView },
      { ...scope, action: AUTHORIZATION_ACTION.workspaceFilesView },
    ],
    request.id
  );
  const denial = access.find((outcome) => !outcome.ok);
  if (denial || access.length !== 2) {
    return {
      ok: false,
      response: httpErrorTranslation.auth.unauthorized(denial?.reason ?? 'ACTION_NOT_GRANTED'),
    };
  }
  return resolved;
}

export const previewPlanRoute = createPlanRouteHandler({
  logMessage: 'plan preview failed',
  resolveRequest: resolvePreviewAccess,
  executeUseCase: (resolvedRequest, deps: PreviewPlanRouteDeps) =>
    deps.useCase.execute(resolvedRequest.parsedRequest.command, resolvedRequest.context),
  mapResult: (result, resolvedRequest) =>
    mapPreviewPlanUseCaseResult(result, resolvedRequest.parsedRequest),
  mapInternalError: mapPreviewPlanInternalError,
}) satisfies (
  request: FastifyRequest<{ Body: unknown }>,
  reply: FastifyReply,
  deps: PreviewPlanRouteDeps
) => Promise<void>;
