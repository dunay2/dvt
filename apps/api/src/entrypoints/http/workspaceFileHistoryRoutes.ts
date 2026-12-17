/** Owned concern: adapt scoped workspace version command and query ports to HTTP. */
import type { FastifyInstance, FastifyReply } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import type {
  CommitWorkspaceFileVersionInput,
  IWorkspaceFileHistoryRepository,
  IWorkspaceFileVersionCommandPort,
} from '../../application/ports/workspaceFileHistory.js';
import {
  InvalidWorkspacePathError,
  WorkspaceFileNotFoundError,
} from '../../application/ports/workspaceFiles.js';
import type { ListWorkspaceFileHistoryUseCase } from '../../application/services/listWorkspaceFileHistoryUseCase.js';

import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';
import {
  authorizeWorkspaceFilesRequest,
  type WorkspaceFilesAuthorizationDeps,
  type WorkspaceFilesQuery,
} from './workspaceFilesRequestScope.js';

type WorkspaceFileHistoryRouteDeps = WorkspaceFilesAuthorizationDeps &
  Readonly<{
    listUseCase: ListWorkspaceFileHistoryUseCase;
    versionQuery: Pick<IWorkspaceFileHistoryRepository, 'getFileVersionContent'>;
    versionCommand: IWorkspaceFileVersionCommandPort;
    rateLimit: { readonly max: number; readonly timeWindow: number };
  }>;

type HistoryPath = Readonly<{ path: string }>;
type HistoryQuery = WorkspaceFilesQuery & Readonly<{ before?: string }>;
type VersionCommitBody = Readonly<{ expectedContentSha256?: unknown; message?: unknown }>;

const INVALID_HISTORY_PATH_PARTS = new Set(['', '.', '..']);
const MAX_COMMIT_MESSAGE_LENGTH = 200;

function parseCommitMessage(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') return null;
  if (value.length > MAX_COMMIT_MESSAGE_LENGTH || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)) return null;
  return value.trim() || undefined;
}

function parseVersionCommitBody(
  body: VersionCommitBody | undefined,
  reply: FastifyReply
): Pick<CommitWorkspaceFileVersionInput, 'expectedContentSha256' | 'message'> | null {
  const expectedContentSha256 = body?.expectedContentSha256;
  if (typeof expectedContentSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(expectedContentSha256)) {
    httpErrorTranslation.respond(
      reply,
      httpErrorTranslation.parse.issue(
        badRequestIssue(HTTP_ERROR_REASON.invalidWorkspaceFileRevision, {
          target: 'expectedContentSha256',
        })
      )
    );
    return null;
  }
  const message = parseCommitMessage(body?.message);
  if (message === null) {
    httpErrorTranslation.respond(
      reply,
      httpErrorTranslation.parse.issue(
        badRequestIssue(HTTP_ERROR_REASON.invalidWorkspaceFileCommitMessage, { target: 'message' })
      )
    );
    return null;
  }
  return message === undefined ? { expectedContentSha256 } : { expectedContentSha256, message };
}

export function registerWorkspaceFileHistoryRoutes(
  app: FastifyInstance,
  deps: WorkspaceFileHistoryRouteDeps
): void {
  const routeOptions = { config: { rateLimit: deps.rateLimit } };
  app.get<{ Params: HistoryPath; Querystring: HistoryQuery }>(
    RUNTIME_ROUTE_PATH.workspaceFileHistory,
    routeOptions,
    async (request, reply) => {
      const authorized = await authorizeWorkspaceFilesRequest(request, reply, deps);
      if (!authorized) return;
      try {
        const path = parseHistoryPath(request.params.path);
        reply.send(await deps.listUseCase.execute(authorized.scope, path, request.query.before));
      } catch (error) {
        respondVersionFailure(reply, error);
      }
    }
  );
  app.get<{ Params: HistoryPath & { revision: string }; Querystring: WorkspaceFilesQuery }>(
    RUNTIME_ROUTE_PATH.workspaceFileVersion,
    routeOptions,
    async (request, reply) => {
      const authorized = await authorizeWorkspaceFilesRequest(request, reply, deps);
      if (!authorized) return;
      try {
        const path = parseHistoryPath(request.params.path);
        const { revision } = request.params;
        const content = await deps.versionQuery.getFileVersionContent(
          authorized.scope,
          path,
          revision
        );
        if (content === null) throw new WorkspaceFileNotFoundError(path);
        reply.send({ path, commitSha: revision, content });
      } catch (error) {
        respondVersionFailure(reply, error);
      }
    }
  );
  registerWorkspaceFileVersionCommand(app, deps);
}

function registerWorkspaceFileVersionCommand(
  app: FastifyInstance,
  deps: WorkspaceFileHistoryRouteDeps
): void {
  const routeOptions = { config: { rateLimit: deps.rateLimit } };
  app.post<{
    Params: HistoryPath;
    Querystring: WorkspaceFilesQuery;
    Body: VersionCommitBody;
  }>(RUNTIME_ROUTE_PATH.workspaceFileHistory, routeOptions, async (request, reply) => {
    const authorized = await authorizeWorkspaceFilesRequest(request, reply, deps, {
      action: AUTHORIZATION_ACTION.workspaceFilesSave,
    });
    if (!authorized) return;
    const body = parseVersionCommitBody(request.body, reply);
    if (body === null) return;
    try {
      const path = parseHistoryPath(request.params.path);
      const result = await deps.versionCommand.commitFileVersion(authorized.scope, {
        path,
        ...body,
        author: authorized.context.principal.subjectId,
      });
      if (result.kind === 'conflict') {
        httpErrorTranslation.respond(reply, httpErrorTranslation.workspaceFiles.revisionConflict());
        return;
      }
      reply.send(result);
    } catch (error) {
      respondVersionFailure(reply, error);
    }
  });
}

function parseHistoryPath(path: string): string {
  if (path.split(/[\\/]/).some((part) => INVALID_HISTORY_PATH_PARTS.has(part))) {
    throw new InvalidWorkspacePathError(path);
  }
  return path;
}

function respondVersionFailure(reply: FastifyReply, error: unknown): void {
  if (error instanceof WorkspaceFileNotFoundError) {
    httpErrorTranslation.respond(reply, httpErrorTranslation.workspaceFiles.notFound());
    return;
  }
  if (!(error instanceof InvalidWorkspacePathError)) throw error;
  httpErrorTranslation.respond(
    reply,
    httpErrorTranslation.parse.issue(
      badRequestIssue(HTTP_ERROR_REASON.invalidWorkspacePath, { target: 'path' })
    )
  );
}
