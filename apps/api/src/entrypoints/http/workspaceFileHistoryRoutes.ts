/** Owned concern: adapt scoped workspace version command and query ports to HTTP. */
import { WorkspaceRelativeProjectRootSchema } from '@dvt/contracts';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';

import type {
  CommitWorkspaceFileVersionInput,
  IWorkspaceFileHistoryRepository,
  IWorkspaceFileVersionCommandPort,
  WorkspaceVersionScope,
} from '../../application/ports/workspaceFileHistory.js';
import {
  InvalidWorkspacePathError,
  WorkspaceFileNotFoundError,
  type WorkspaceStorageScope,
} from '../../application/ports/workspaceFiles.js';
import type { ListWorkspaceFileHistoryUseCase } from '../../application/services/listWorkspaceFileHistoryUseCase.js';

import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';
import {
  authorizeVersion,
  authorizeWorkspaceFilesRequest,
  type GraphAccess,
  type WorkspaceFilesAuthorizationDeps,
  type WorkspaceFilesQuery,
} from './workspaceFilesRequestScope.js';

type WorkspaceFileHistoryRouteDeps = WorkspaceFilesAuthorizationDeps &
  Readonly<{
    graph?: GraphAccess;
    listUseCase: ListWorkspaceFileHistoryUseCase;
    versionQuery: Pick<
      IWorkspaceFileHistoryRepository,
      'getFileVersionContent' | 'getDbtProjectGitStatus'
    >;
    versionCommand: IWorkspaceFileVersionCommandPort;
    rateLimit: { readonly max: number; readonly timeWindow: number };
  }>;

type HistoryPath = Readonly<{ path: string }>;
type HistoryQuery = WorkspaceFilesQuery & Readonly<{ before?: string; dbtProjectRoot?: string }>;
type VersionCommitBody = Readonly<{
  expectedContentSha256?: unknown;
  message?: unknown;
  dbtProject?: unknown;
}>;

const INVALID_HISTORY_PATH_PARTS = new Set(['', '.', '..']);
const projectReview = z
  .object({
    expectedHead: z
      .string()
      .regex(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/)
      .nullable(),
  })
  .strict()
  .optional();
const MAX_COMMIT_MESSAGE_LENGTH = 200;

function parseCommitMessage(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') return null;
  if (value.length > MAX_COMMIT_MESSAGE_LENGTH || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)) return null;
  return value.trim() || undefined;
}

function invalidRevision(
  reply: FastifyReply,
  target: 'dbtProject' | 'expectedContentSha256'
): null {
  httpErrorTranslation.respond(
    reply,
    httpErrorTranslation.parse.issue(
      badRequestIssue(HTTP_ERROR_REASON.invalidWorkspaceFileRevision, { target })
    )
  );
  return null;
}
function parseVersionCommitBody(
  body: VersionCommitBody | undefined,
  reply: FastifyReply
): Pick<
  CommitWorkspaceFileVersionInput,
  'expectedContentSha256' | 'message' | 'dbtProject'
> | null {
  const expectedContentSha256 = body?.expectedContentSha256;
  const dbt = projectReview.safeParse(body?.dbtProject);
  if (!dbt.success) return invalidRevision(reply, 'dbtProject');
  if (typeof expectedContentSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(expectedContentSha256))
    return invalidRevision(reply, 'expectedContentSha256');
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
  return {
    expectedContentSha256,
    ...(message === undefined ? {} : { message }),
    ...(dbt.data ? { dbtProject: dbt.data } : {}),
  };
}

function versionScope(scope: WorkspaceStorageScope, query: HistoryQuery): WorkspaceVersionScope {
  if (query.dbtProjectRoot === undefined) return scope;
  const root = WorkspaceRelativeProjectRootSchema.safeParse(query.dbtProjectRoot);
  if (!root.success || root.data !== query.dbtProjectRoot)
    throw new InvalidWorkspacePathError('dbtProjectRoot');
  return { ...scope, dbtProjectRoot: root.data };
}

function registerDbtGitStatus(app: FastifyInstance, deps: WorkspaceFileHistoryRouteDeps): void {
  app.get<{ Querystring: WorkspaceFilesQuery & { path?: string } }>(
    RUNTIME_ROUTE_PATH.dbtProjectGitStatus,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const access = await authorizeWorkspaceFilesRequest(request, reply, deps);
      if (!access) return;
      try {
        const file = parseHistoryPath(request.query.path);
        reply.send(await deps.versionQuery.getDbtProjectGitStatus(access.scope, file));
      } catch (error) {
        respondVersionFailure(reply, error);
      }
    }
  );
}
export function registerWorkspaceFileHistoryRoutes(
  app: FastifyInstance,
  deps: WorkspaceFileHistoryRouteDeps
): void {
  registerDbtGitStatus(app, deps);
  const routeOptions = { config: { rateLimit: deps.rateLimit } };
  app.get<{ Params: HistoryPath; Querystring: HistoryQuery }>(
    RUNTIME_ROUTE_PATH.workspaceFileHistory,
    routeOptions,
    async (request, reply) => {
      const authorized = await authorizeVersion(request, reply, deps);
      if (!authorized) return;
      try {
        const path = parseHistoryPath(request.params.path);
        reply.send(
          await deps.listUseCase.execute(
            versionScope(authorized.scope, request.query),
            path,
            request.query.before
          )
        );
      } catch (error) {
        respondVersionFailure(reply, error);
      }
    }
  );
  app.get<{ Params: HistoryPath & { revision: string }; Querystring: HistoryQuery }>(
    RUNTIME_ROUTE_PATH.workspaceFileVersion,
    routeOptions,
    async (request, reply) => {
      const authorized = await authorizeVersion(request, reply, deps);
      if (!authorized) return;
      try {
        const path = parseHistoryPath(request.params.path);
        const { revision } = request.params;
        const content = await deps.versionQuery.getFileVersionContent(
          versionScope(authorized.scope, request.query),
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
    const authorized = await authorizeVersion(request, reply, deps);
    if (!authorized) return;
    const body = parseVersionCommitBody(request.body, reply);
    if (body === null) return;
    if (body.dbtProject && !(await authorizeWorkspaceFilesRequest(request, reply, deps))) return;
    try {
      const path = parseHistoryPath(request.params.path);
      const result = await deps.versionCommand.commitFileVersion(authorized.scope, {
        path,
        ...body,
        ...(authorized.readNative ? { readNative: authorized.readNative } : {}),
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

function parseHistoryPath(path: string | undefined): string {
  if (typeof path !== 'string') throw new InvalidWorkspacePathError('path');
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
