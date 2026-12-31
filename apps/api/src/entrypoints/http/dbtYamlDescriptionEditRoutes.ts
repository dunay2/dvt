/** Owned concern: adapt governed dbt YAML description proposal and mutation rails to HTTP. */
import {
  ApplyDbtYamlDescriptionEditRequestSchema,
  ProposeDbtYamlDescriptionEditRequestSchema,
  RevertDbtYamlDescriptionEditRequestSchema,
} from '@dvt/contracts';
import type { FastifyInstance, FastifyReply } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import type { IAuthenticator } from '../../application/ports/auth.js';
import { DbtProjectFileAuthorityRequiredError } from '../../application/ports/dbtProjectImport.js';
import {
  DbtYamlDescriptionDocumentInvalidError,
  DbtYamlDescriptionProposalMismatchError,
  DbtYamlDescriptionReceiptInvalidError,
  DbtYamlDescriptionResourceAmbiguousError,
  DbtYamlDescriptionResourceNotFoundError,
  DbtYamlDescriptionResourceUnsupportedError,
  DbtYamlDescriptionRevisionConflictError,
  type IApplyDbtYamlDescriptionEditCommand,
  type IProposeDbtYamlDescriptionEditQuery,
  type IRevertDbtYamlDescriptionEditCommand,
} from '../../application/ports/dbtYamlDescriptionEdit.js';
import {
  type WorkspaceStorageScope,
  InvalidWorkspacePathError,
  WorkspaceFileBatchIdempotencyConflictError,
  WorkspaceFileNotFoundError,
} from '../../application/ports/workspaceFiles.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';

import {
  authorizeScopedDbtProjectFiles,
  type DbtProjectFileScopeQuery,
} from './dbtProjectFileRouteAuthorization.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type DbtYamlDescriptionEditRouteDeps = Readonly<{
  authenticator: IAuthenticator;
  authorizer: AuthorizeCommandScopeService;
  proposalQuery: IProposeDbtYamlDescriptionEditQuery;
  applyCommand: IApplyDbtYamlDescriptionEditCommand;
  revertCommand: IRevertDbtYamlDescriptionEditCommand;
  rateLimit: { readonly max: number; readonly timeWindow: number };
}>;

export function registerDbtYamlDescriptionEditRoutes(
  app: FastifyInstance,
  deps: DbtYamlDescriptionEditRouteDeps
): void {
  registerEdit(app, deps, {
    path: RUNTIME_ROUTE_PATH.dbtYamlDescriptionEditProposals,
    schema: ProposeDbtYamlDescriptionEditRequestSchema,
    action: AUTHORIZATION_ACTION.workspaceFilesView,
    execute: (input) => deps.proposalQuery.propose(input),
  });
  registerEdit(app, deps, {
    path: RUNTIME_ROUTE_PATH.dbtYamlDescriptionEditApplications,
    schema: ApplyDbtYamlDescriptionEditRequestSchema,
    action: AUTHORIZATION_ACTION.workspaceFilesSave,
    execute: (input) => deps.applyCommand.apply(input),
  });
  registerEdit(app, deps, {
    path: RUNTIME_ROUTE_PATH.dbtYamlDescriptionEditReverts,
    schema: RevertDbtYamlDescriptionEditRequestSchema,
    action: AUTHORIZATION_ACTION.workspaceFilesSave,
    execute: (input) => deps.revertCommand.revert(input),
  });
}

type DescriptionAction<Input> = Readonly<{
  path: string;
  action: Parameters<typeof authorizeScopedDbtProjectFiles>[3];
  schema: { safeParse: (body: unknown) => { success: false } | { success: true; data: Input } };
  execute: (input: Input & { scope: WorkspaceStorageScope }) => Promise<unknown>;
}>;

function registerEdit<Input>(
  app: FastifyInstance,
  deps: DbtYamlDescriptionEditRouteDeps,
  edit: DescriptionAction<Input>
): void {
  app.post<{ Querystring: DbtProjectFileScopeQuery }>(
    edit.path,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const parsed = edit.schema.safeParse(request.body);
      if (!parsed.success) return respondInvalidRequest(reply);
      const grant = await authorizeScopedDbtProjectFiles(request, reply, deps, edit.action);
      if (!grant) return;
      try {
        reply.code(200).send(await edit.execute({ scope: grant.scope, ...parsed.data }));
      } catch (error) {
        if (!respondDomainError(reply, error)) throw error;
      }
    }
  );
}

function respondInvalidRequest(reply: FastifyReply): void {
  httpErrorTranslation.respond(
    reply,
    httpErrorTranslation.parse.issue(
      badRequestIssue(HTTP_ERROR_REASON.invalidDbtYamlDescriptionEditRequest, { target: 'body' })
    )
  );
}

const descriptions = [
  [DbtProjectFileAuthorityRequiredError, 409, HTTP_ERROR_REASON.dbtProjectFileAuthorityRequired],
  [
    WorkspaceFileBatchIdempotencyConflictError,
    409,
    HTTP_ERROR_REASON.dbtYamlDescriptionIdempotencyConflict,
  ],
  [DbtYamlDescriptionReceiptInvalidError, 409, HTTP_ERROR_REASON.dbtYamlDescriptionReceiptInvalid],
  [
    DbtYamlDescriptionProposalMismatchError,
    409,
    HTTP_ERROR_REASON.dbtYamlDescriptionProposalMismatch,
  ],
  [
    DbtYamlDescriptionRevisionConflictError,
    409,
    HTTP_ERROR_REASON.dbtYamlDescriptionRevisionConflict,
  ],
  [
    DbtYamlDescriptionResourceNotFoundError,
    404,
    HTTP_ERROR_REASON.dbtYamlDescriptionResourceNotFound,
  ],
  [WorkspaceFileNotFoundError, 404, HTTP_ERROR_REASON.dbtYamlDescriptionResourceNotFound],
  [
    DbtYamlDescriptionResourceAmbiguousError,
    422,
    HTTP_ERROR_REASON.dbtYamlDescriptionResourceAmbiguous,
  ],
  [
    DbtYamlDescriptionResourceUnsupportedError,
    422,
    HTTP_ERROR_REASON.dbtYamlDescriptionResourceUnsupported,
  ],
  [
    DbtYamlDescriptionDocumentInvalidError,
    422,
    HTTP_ERROR_REASON.dbtYamlDescriptionDocumentInvalid,
  ],
] as const;
const errorType = { 404: 'not_found', 409: 'conflict', 422: 'unprocessable_entity' } as const;

function respondDomainError(reply: FastifyReply, error: unknown): boolean {
  if (error instanceof InvalidWorkspacePathError) {
    respondInvalidRequest(reply);
    return true;
  }
  const mapped = descriptions.find(([kind]) => error instanceof kind);
  if (!mapped) return false;
  const [, status, reason] = mapped;
  reply.code(status).send({ error: { type: errorType[status], reason } });
  return true;
}
