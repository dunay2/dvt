/** Owned concern: authorize file-backed dbt project routes against graph and file capabilities. */
import type { FastifyReply, FastifyRequest } from 'fastify';

import {
  AUTHORIZATION_ACTION,
  buildEnvironmentAccessScope,
} from '../../application/ports/accessDecision.js';
import type { IAuthenticator } from '../../application/ports/auth.js';
import type { AuthorizedExecutionContext } from '../../application/ports/authContract.js';
import type { WorkspaceStorageScope } from '../../application/ports/workspaceFiles.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';
import { EnvironmentId, ProjectId, TenantId } from '../../domain/auth/types.js';

import { authorizeExecutionScope } from './authorizeExecutionScope.js';
import { extractBearerToken } from './extractBearerToken.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import type { HttpErrorReason } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue, type RouteParseResult } from './routeParseIssue.js';

export type DbtProjectFileScopeQuery = Readonly<{
  tenantId?: string;
  projectId?: string;
  environmentId?: string;
}>;

export type DbtProjectFileRouteAuthDeps = Readonly<{
  authenticator: IAuthenticator;
  authorizer: AuthorizeCommandScopeService;
}>;

export function parseDbtProjectFileScope(
  input: DbtProjectFileScopeQuery,
  invalidReason: HttpErrorReason = HTTP_ERROR_REASON.invalidDbtProjectGraphRequest
): RouteParseResult<ReturnType<typeof buildEnvironmentAccessScope>> {
  const tenantId = TenantId.parse(input.tenantId ?? '');
  const projectId = ProjectId.parse(input.projectId ?? '');
  const environmentId = EnvironmentId.parse(input.environmentId ?? '');
  if (!tenantId.ok) return invalidDbtProjectFileScope(invalidReason);
  if (!projectId.ok) return invalidDbtProjectFileScope(invalidReason);
  if (!environmentId.ok) return invalidDbtProjectFileScope(invalidReason);
  return {
    ok: true,
    value: buildEnvironmentAccessScope(tenantId.value, projectId.value, environmentId.value),
  };
}

function invalidDbtProjectFileScope(reason: HttpErrorReason): RouteParseResult<never> {
  return { ok: false, issue: badRequestIssue(reason, { target: 'query' }) };
}

type DbtFileAction =
  typeof AUTHORIZATION_ACTION.workspaceFilesView | typeof AUTHORIZATION_ACTION.workspaceFilesSave;
export type DbtImportActions =
  | readonly [DbtFileAction]
  | readonly [
      typeof AUTHORIZATION_ACTION.workspaceFilesView,
      typeof AUTHORIZATION_ACTION.workspaceFilesSave,
    ];

type DbtAccess = Promise<
  { readonly scope: WorkspaceStorageScope; readonly context: AuthorizedExecutionContext } | false
>;

/** File operations whose query consists solely of the environment scope. */
export function authorizeScopedDbtProjectFiles(
  request: FastifyRequest<{ Querystring: DbtProjectFileScopeQuery }>,
  reply: FastifyReply,
  deps: DbtProjectFileRouteAuthDeps,
  fileAction: DbtFileAction | 'read-and-save'
): DbtAccess {
  const parsed = parseDbtProjectFileScope(request.query);
  if (!parsed.ok) {
    httpErrorTranslation.respond(reply, httpErrorTranslation.parse.issue(parsed.issue));
    return Promise.resolve(false);
  }
  if (fileAction === 'read-and-save') {
    return authorizeDbtProjectActions(request, reply, deps, {
      accessScope: parsed.value,
      actions: [
        AUTHORIZATION_ACTION.workspaceGraphDraftView,
        AUTHORIZATION_ACTION.workspaceFilesView,
        AUTHORIZATION_ACTION.workspaceFilesSave,
      ],
    });
  }
  return authorizeDbtProjectFileRequest(request, reply, deps, {
    accessScope: parsed.value,
    fileAction,
  });
}

export function authorizeDbtProjectFileRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: DbtProjectFileRouteAuthDeps,
  {
    accessScope,
    fileAction,
  }: Readonly<{
    accessScope: ReturnType<typeof buildEnvironmentAccessScope>;
    fileAction: DbtFileAction;
  }>
): DbtAccess {
  return authorizeDbtProjectActions(request, reply, deps, {
    accessScope,
    actions: [AUTHORIZATION_ACTION.workspaceGraphDraftView, fileAction],
  });
}

export async function authorizeDbtProjectActions(
  request: FastifyRequest,
  reply: FastifyReply,
  deps: DbtProjectFileRouteAuthDeps,
  {
    accessScope,
    actions: [action, ...additional],
  }: Readonly<{
    accessScope: ReturnType<typeof buildEnvironmentAccessScope>;
    actions:
      | DbtImportActions
      | readonly [typeof AUTHORIZATION_ACTION.workspaceGraphDraftView, ...DbtImportActions];
  }>
): DbtAccess {
  const auth = await authorizeExecutionScope({
    authenticator: deps.authenticator,
    authorizer: deps.authorizer,
    token: extractBearerToken(request.headers.authorization),
    requestId: request.id,
    requestedScope: { ...accessScope, action },
  });
  if (!auth.ok) {
    httpErrorTranslation.respond(reply, auth.response);
    return false;
  }

  for (const requirement of additional) {
    const fileAuthorization = await deps.authorizer.authorize(
      auth.context.principal,
      { ...accessScope, action: requirement },
      request.id
    );
    if (!fileAuthorization.ok) {
      httpErrorTranslation.respond(
        reply,
        httpErrorTranslation.auth.unauthorized(fileAuthorization.reason)
      );
      return false;
    }
  }

  return {
    context: auth.context,
    scope: {
      tenantId: accessScope.tenantId.value,
      projectId: accessScope.projectId.value,
      environmentId: accessScope.environmentId.value,
    },
  };
}
