/** Owned concern: authenticate and authorize the exact scope shared by workspace-file rails. */
import { WORKSPACE_GRAPH_DRAFT_CAPABILITY_MODE } from '@dvt/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';

import {
  AUTHORIZATION_ACTION,
  type EnvironmentAccessScope,
} from '../../application/ports/accessDecision.js';
import type { AuthorizedExecutionContext, IAuthenticator } from '../../application/ports/auth.js';
import {
  isNativeVersionPath,
  type NativeRevision,
} from '../../application/ports/workspaceFileHistory.js';
import {
  WorkspaceFileNotFoundError,
  type WorkspaceStorageScope,
} from '../../application/ports/workspaceFiles.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';
import type { AuthorizeWorkspaceGraphDraftCapabilityService } from '../../application/services/authorizeWorkspaceGraphDraftCapabilityService.js';
import type { GetWorkspaceGraphDraftUseCase } from '../../application/services/getWorkspaceGraphDraftUseCase.js';

import { authorizeExecutionScope } from './authorizeExecutionScope.js';
import { extractBearerToken } from './extractBearerToken.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import {
  parseRequiredEnvironmentScope,
  type EnvironmentScopeQuery,
} from './routeParserPrimitives.js';
export type WorkspaceFilesQuery = EnvironmentScopeQuery;
type WorkspaceFilesAction =
  typeof AUTHORIZATION_ACTION.workspaceFilesView | typeof AUTHORIZATION_ACTION.workspaceFilesSave;
export type WorkspaceFilesAuthorizationDeps = {
  readonly authenticator: IAuthenticator;
  readonly authorizer: AuthorizeCommandScopeService;
};
export type WorkspaceFilesAccess = Readonly<{
  scope: WorkspaceStorageScope;
  requestedScope: EnvironmentAccessScope;
  context: AuthorizedExecutionContext<WorkspaceFilesAction>;
}>;
export async function authorizeWorkspaceFilesRequest(
  request: FastifyRequest<{ Querystring: WorkspaceFilesQuery }>,
  reply: FastifyReply,
  deps: WorkspaceFilesAuthorizationDeps,
  options: { readonly action?: WorkspaceFilesAction } = {}
): Promise<WorkspaceFilesAccess | false> {
  const parsed = parseRequiredEnvironmentScope(request.query);
  if (!parsed.ok) {
    httpErrorTranslation.respond(reply, httpErrorTranslation.parse.issue(parsed.issue));
    return false;
  }

  const auth = await authorizeExecutionScope({
    authenticator: deps.authenticator,
    authorizer: deps.authorizer,
    token: extractBearerToken(request.headers.authorization),
    requestId: request.id,
    requestedScope: {
      ...parsed.value,
      action: options.action ?? AUTHORIZATION_ACTION.workspaceFilesView,
    },
  });
  if (!auth.ok) {
    httpErrorTranslation.respond(reply, auth.response);
    return false;
  }

  return {
    context: auth.context,
    requestedScope: parsed.value,
    scope: {
      tenantId: parsed.value.tenantId.value,
      projectId: parsed.value.projectId.value,
      environmentId: parsed.value.environmentId.value,
    },
  };
}

export async function authorizeFlowViewRemoval(
  request: FastifyRequest<{ Querystring: WorkspaceFilesQuery }>,
  reply: FastifyReply,
  deps: WorkspaceFilesAuthorizationDeps
): Promise<WorkspaceFilesAccess | false> {
  const write = await authorizeWorkspaceFilesRequest(request, reply, deps, {
    action: AUTHORIZATION_ACTION.workspaceFilesSave,
  });
  if (!write) return false;
  const read = await deps.authorizer.authorize(
    write.context.principal,
    {
      ...write.requestedScope,
      action: AUTHORIZATION_ACTION.workspaceFilesView,
    },
    request.id
  );
  if (read.ok) return write;
  httpErrorTranslation.respond(reply, httpErrorTranslation.auth.unauthorized(read.reason));
  return false;
}

export type GraphAccess = Readonly<{
  capability: Pick<AuthorizeWorkspaceGraphDraftCapabilityService, 'authorize'>;
  reader: Pick<GetWorkspaceGraphDraftUseCase, 'execute'>;
}>;

type Request = FastifyRequest<{ Params: { path: string }; Querystring: WorkspaceFilesQuery }>;
type Access = WorkspaceFilesAccess & { readNative?: () => Promise<NativeRevision> };
function unavailable(reply: FastifyReply): false {
  httpErrorTranslation.respond(reply, httpErrorTranslation.workspaceFiles.notFound());
  return false;
}
export async function authorizeVersion(
  request: Request,
  reply: FastifyReply,
  deps: WorkspaceFilesAuthorizationDeps & { graph?: GraphAccess }
): Promise<Access | false> {
  const write = request.method === 'POST';
  const file = await authorizeWorkspaceFilesRequest(request, reply, deps, {
    action: write
      ? AUTHORIZATION_ACTION.workspaceFilesSave
      : AUTHORIZATION_ACTION.workspaceFilesView,
  });
  if (!file || !isNativeVersionPath(request.params.path)) return file;
  if (!deps.graph) return unavailable(reply);
  const decision = await deps.graph.capability.authorize({
    principal: file.context.principal,
    requestId: request.id,
    requestedScope: file.requestedScope,
  });
  if (decision.capability.mode === WORKSPACE_GRAPH_DRAFT_CAPABILITY_MODE.forbidden)
    return unavailable(reply);
  if (!write) return file;
  if (!(await authorizeWorkspaceFilesRequest(request, reply, deps))) return false;
  const { reader } = deps.graph;
  return { ...file, readNative: () => loadNativeRevision(reader, decision, request.params.path) };
}
async function loadNativeRevision(
  reader: GraphAccess['reader'],
  decision: Parameters<GraphAccess['reader']['execute']>[0],
  path: string
): Promise<NativeRevision> {
  const { response } = await reader.execute(decision);
  if (response.kind !== 'ok') throw new WorkspaceFileNotFoundError(path);
  const authority = response.authoringAuthority;
  if (authority.kind !== 'resolved' || authority.binding.authority.kind !== 'graph-draft')
    throw new WorkspaceFileNotFoundError(path);
  return response.record;
}
