/**
 * Owned concern: adapt protected workspace-file command/query rails to HTTP.
 */
import type { FastifyInstance, FastifyReply } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import type { IAuthenticator } from '../../application/ports/auth.js';
import {
  InvalidWorkspacePathError,
  WorkspaceFileNotFoundError,
} from '../../application/ports/workspaceFiles.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';
import type { DeleteFlowViewUseCase } from '../../application/services/deleteFlowViewUseCase.js';
import type { GetWorkspaceFileContentUseCase } from '../../application/services/getWorkspaceFileContentUseCase.js';
import type { ListWorkspaceFilesUseCase } from '../../application/services/listWorkspaceFilesUseCase.js';
import type { SaveWorkspaceFileContentUseCase } from '../../application/services/saveWorkspaceFileContentUseCase.js';

import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue, type RouteParseResult } from './routeParseIssue.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';
import {
  parseSaveWorkspaceFileContentBody,
  parseViewRemoval,
} from './workspaceFileRevisionInput.js';
import {
  authorizeFlowViewRemoval,
  authorizeWorkspaceFilesRequest,
  type WorkspaceFilesQuery,
} from './workspaceFilesRequestScope.js';

type WorkspaceFilePathParams = {
  readonly path: string;
};

type SaveWorkspaceFileContentBody = {
  readonly content?: unknown;
  readonly expectedRevision?: unknown;
};

type WorkspaceFilesRouteDeps = {
  readonly authenticator: IAuthenticator;
  readonly authorizer: AuthorizeCommandScopeService;
  readonly listUseCase: ListWorkspaceFilesUseCase;
  readonly getUseCase: GetWorkspaceFileContentUseCase;
  readonly deleteFlowView: DeleteFlowViewUseCase;
  readonly saveUseCase: SaveWorkspaceFileContentUseCase;
  readonly rateLimit: { readonly max: number; readonly timeWindow: number };
};

export function registerWorkspaceFilesRoutes(
  app: FastifyInstance,
  deps: WorkspaceFilesRouteDeps
): void {
  registerList(app, deps);
  registerFileQuery(app, deps);
  registerSave(app, deps);
  registerViewRemoval(app, deps);
}

type DirectoryQuery = { directory?: string; cursor?: string };
function requestedDirectory({
  directory,
  cursor,
}: DirectoryQuery): (DirectoryQuery & { directory: string }) | null {
  if (directory === undefined && cursor === undefined) return null;
  if (typeof directory !== 'string') throw new InvalidWorkspacePathError('directory');
  if (cursor === undefined) return { directory };
  if (typeof cursor !== 'string') throw new InvalidWorkspacePathError('directory');
  return { directory, cursor };
}

function registerList(app: FastifyInstance, deps: WorkspaceFilesRouteDeps): void {
  app.get<{ Querystring: WorkspaceFilesQuery & DirectoryQuery }>(
    RUNTIME_ROUTE_PATH.workspaceFiles,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const authorized = await authorizeWorkspaceFilesRequest(request, reply, deps);
      if (!authorized) return;

      try {
        const input = requestedDirectory(request.query);
        const files = input
          ? await deps.listUseCase.directoryPage(authorized.scope, input)
          : await deps.listUseCase.execute(authorized.scope);
        reply.code(200).send(files);
      } catch (error) {
        respondFileError(reply, error, 'directory');
      }
    }
  );
}

function registerFileQuery(app: FastifyInstance, deps: WorkspaceFilesRouteDeps): void {
  app.get<{ Params: WorkspaceFilePathParams; Querystring: WorkspaceFilesQuery }>(
    RUNTIME_ROUTE_PATH.workspaceFileContent,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const authorized = await authorizeWorkspaceFilesRequest(request, reply, deps);
      if (!authorized) return;
      try {
        reply.code(200).send(await deps.getUseCase.execute(authorized.scope, request.params.path));
      } catch (error) {
        respondFileError(reply, error);
      }
    }
  );
}

function registerSave(app: FastifyInstance, deps: WorkspaceFilesRouteDeps): void {
  app.post<{
    Params: WorkspaceFilePathParams;
    Querystring: WorkspaceFilesQuery;
    Body: SaveWorkspaceFileContentBody;
  }>(
    RUNTIME_ROUTE_PATH.workspaceFileContent,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const authorized = await authorizeWorkspaceFilesRequest(request, reply, deps, {
        action: AUTHORIZATION_ACTION.workspaceFilesSave,
      });
      if (!authorized) return;

      await handleMutation(reply, parseSaveWorkspaceFileContentBody(request.body), (input) =>
        deps.saveUseCase.execute(authorized.scope, { path: request.params.path, ...input })
      );
    }
  );
}

function registerViewRemoval(app: FastifyInstance, deps: WorkspaceFilesRouteDeps): void {
  app.delete<{ Params: WorkspaceFilePathParams; Querystring: WorkspaceFilesQuery; Body: unknown }>(
    RUNTIME_ROUTE_PATH.workspaceFileContent,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const authorized = await authorizeFlowViewRemoval(request, reply, deps);
      if (!authorized) return;
      await handleMutation(reply, parseViewRemoval(request.body), (input) =>
        deps.deleteFlowView.execute(authorized.scope, { path: request.params.path, ...input })
      );
    }
  );
}

async function handleMutation<T>(
  reply: FastifyReply,
  parsed: RouteParseResult<T>,
  run: (input: T) => Promise<Readonly<{ kind: string }>>
): Promise<void> {
  if (!parsed.ok) {
    httpErrorTranslation.respond(reply, httpErrorTranslation.parse.issue(parsed.issue));
    return;
  }
  try {
    const result = await run(parsed.value);
    if (result.kind === 'conflict') {
      httpErrorTranslation.respond(reply, httpErrorTranslation.workspaceFiles.revisionConflict());
      return;
    }
    reply.code(200).send(result);
  } catch (error) {
    respondFileError(reply, error);
  }
}
function respondFileError(
  reply: FastifyReply,
  error: unknown,
  target: 'path' | 'directory' = 'path'
): void {
  if (error instanceof WorkspaceFileNotFoundError) {
    httpErrorTranslation.respond(reply, httpErrorTranslation.workspaceFiles.notFound());
    return;
  }
  if (!(error instanceof InvalidWorkspacePathError)) throw error;
  httpErrorTranslation.respond(
    reply,
    httpErrorTranslation.parse.issue(
      badRequestIssue(HTTP_ERROR_REASON.invalidWorkspacePath, { target })
    )
  );
}
