/** Authenticate the active environment before looking up one terminal event. */
import type { FastifyReply, FastifyRequest } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import type { IAuthenticator } from '../../application/ports/auth.js';
import type {
  DbtEvidenceQuery,
  DbtEvidenceAccess,
  IReadDbtTestFailureSample,
  IReadDbtStepEvidence,
} from '../../application/ports/dbtStepEvidence.js';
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

type Detail = { event: DbtEvidenceQuery; logs: DbtEvidenceAccess };
async function authorizeEvent(
  request: Request,
  reply: FastifyReply,
  deps: Dependencies
): Promise<Detail | undefined> {
  reply.header('Cache-Control', 'private, no-store');
  const scope = parseRequiredEnvironmentScope(request.query);
  if (!scope.ok) {
    httpErrorTranslation.respond(reply, httpErrorTranslation.parse.issue(scope.issue));
    return;
  }
  const event = parseStepEvent(request.params);
  if (!event.ok) {
    httpErrorTranslation.respond(reply, httpErrorTranslation.parse.issue(event.issue));
    return;
  }
  const auth = await authorizeExecutionScope({
    authenticator: deps.authenticator,
    authorizer: deps.authorizer,
    token: extractBearerToken(request.headers.authorization),
    requestId: request.id,
    requestedScope: { ...scope.value, action: GET_RUN_EVENTS_ACTION },
  });
  if (!auth.ok) {
    httpErrorTranslation.respond(reply, auth.response);
    return;
  }
  return { event: event.value, logs: auth.context };
}

async function serveDetail(reply: FastifyReply, read: () => Promise<unknown>): Promise<void> {
  try {
    const result = await read();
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

export async function readDbtStepEvidenceRoute(
  request: Request,
  reply: FastifyReply,
  deps: Dependencies & { useCase: IReadDbtStepEvidence }
): Promise<void> {
  const grant = await authorizeEvent(request, reply, deps);
  if (grant) await serveDetail(reply, () => deps.useCase.execute(grant.event, grant.logs));
}

export async function readDbtTestFailureSampleRoute(
  request: Request,
  reply: FastifyReply,
  deps: Dependencies & { useCase: IReadDbtTestFailureSample }
): Promise<void> {
  const grant = await authorizeEvent(request, reply, deps);
  if (!grant) return;
  const { event, logs } = grant;
  const data = await deps.authorizer.authorize(
    logs.principal,
    { ...logs.scope, action: AUTHORIZATION_ACTION.workspaceSourceImportView },
    request.id
  );
  if (!data.ok)
    return httpErrorTranslation.respond(reply, httpErrorTranslation.auth.unauthorized(data.reason));
  await serveDetail(reply, () => deps.useCase.execute(event, logs, data.context));
}
