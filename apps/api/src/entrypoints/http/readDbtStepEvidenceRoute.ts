/** Authenticate the active environment before looking up one terminal event. */
import type { FastifyReply, FastifyRequest } from 'fastify';

import type { IAuthenticator } from '../../application/ports/auth.js';
import type { IReadDbtStepEvidence } from '../../application/ports/dbtStepEvidence.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';

import { authorizeExecutionScope } from './authorizeExecutionScope.js';
import { extractBearerToken } from './extractBearerToken.js';
import { GET_RUN_EVENTS_ACTION } from './getRunEventsRouteParser.constants.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';
import {
  normalizeRequiredString,
  parseOptionalInt,
  parseRequiredEnvironmentScope,
  type EnvironmentScopeQuery,
} from './routeParserPrimitives.js';

type Request = FastifyRequest<{
  Params: { runId: string; runSeq: string };
  Querystring: EnvironmentScopeQuery;
}>;
type Dependencies = Readonly<{
  authenticator: IAuthenticator;
  authorizer: AuthorizeCommandScopeService;
  useCase: IReadDbtStepEvidence;
}>;

function parseStepEvent(
  params: Request['params']
):
  | Readonly<{ ok: false; issue: ReturnType<typeof badRequestIssue> }>
  | Readonly<{ ok: true; value: { runId: string; runSeq: number } }> {
  const runSeq = parseOptionalInt(params.runSeq);
  const runId = normalizeRequiredString(params.runId);
  if (!runId)
    return {
      ok: false,
      issue: badRequestIssue(HTTP_ERROR_REASON.invalidRunId, { target: 'runId' }),
    } as const;
  if (!runSeq || !Number.isSafeInteger(runSeq))
    return {
      ok: false,
      issue: badRequestIssue(HTTP_ERROR_REASON.invalidRunSequence, { target: 'runSeq' }),
    } as const;
  return { ok: true, value: { runId, runSeq } } as const;
}

export async function readDbtStepEvidenceRoute(
  request: Request,
  reply: FastifyReply,
  deps: Dependencies
): Promise<void> {
  reply.header('Cache-Control', 'private, no-store');
  const scope = parseRequiredEnvironmentScope(request.query);
  if (!scope.ok)
    return httpErrorTranslation.respond(reply, httpErrorTranslation.parse.issue(scope.issue));
  const event = parseStepEvent(request.params);
  if (!event.ok)
    return httpErrorTranslation.respond(reply, httpErrorTranslation.parse.issue(event.issue));
  const auth = await authorizeExecutionScope({
    authenticator: deps.authenticator,
    authorizer: deps.authorizer,
    token: extractBearerToken(request.headers.authorization),
    requestId: request.id,
    requestedScope: { ...scope.value, action: GET_RUN_EVENTS_ACTION },
  });
  if (!auth.ok) return httpErrorTranslation.respond(reply, auth.response);
  try {
    const result = await deps.useCase.execute(event.value, auth.context);
    if (!result)
      return httpErrorTranslation.respond(
        reply,
        httpErrorTranslation.runtime.dbtStepEvidenceUnavailable()
      );
    reply.code(200).send(result);
  } catch (error) {
    const mapped = httpErrorTranslation.runtime.domainError(error);
    if (!mapped) throw error;
    httpErrorTranslation.respond(reply, mapped);
  }
}
