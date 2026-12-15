/** Require graph access as well as file access for native Git paths. */
import { WORKSPACE_GRAPH_DRAFT_CAPABILITY_MODE } from '@dvt/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import {
  isNativeVersionPath,
  type NativeRevision,
} from '../../application/ports/workspaceFileHistory.js';
import { WorkspaceFileNotFoundError } from '../../application/ports/workspaceFiles.js';
import type { AuthorizeWorkspaceGraphDraftCapabilityService } from '../../application/services/authorizeWorkspaceGraphDraftCapabilityService.js';
import type { GetWorkspaceGraphDraftUseCase } from '../../application/services/getWorkspaceGraphDraftUseCase.js';

import { httpErrorTranslation } from './httpErrorTranslation.js';
import {
  authorizeWorkspaceFilesRequest,
  type WorkspaceFilesAccess,
  type WorkspaceFilesAuthorizationDeps,
  type WorkspaceFilesQuery,
} from './workspaceFilesRequestScope.js';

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
