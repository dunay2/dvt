/** Govern project validation, package installation and import on scoped file routes. */
import {
  DbtProjectImportCommandSchema,
  ValidateDbtProjectImportRequestSchema,
  InstallDbtProjectPackagesCommandSchema,
} from '@dvt/contracts';
import type { FastifyInstance, FastifyReply } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import {
  DbtProjectImportAuthorityConflictError,
  DbtProjectImportCanvasOccupiedError,
  DbtProjectImportIdempotencyMismatchError,
  DbtProjectImportInProgressError,
  DbtProjectImportProjectionError,
  DbtProjectImportRejectedError,
  DbtProjectImportStaleReceiptError,
} from '../../application/ports/dbtProjectImport.js';
import { DbtPackageInstallationError } from '../../application/ports/dbtProjectPackages.js';
import type { WorkspaceStorageScope } from '../../application/ports/workspaceFiles.js';
import type { InstallDbtProjectPackages } from '../../application/services/dbt/InstallDbtProjectPackages.js';
import type { ImportDbtProjectUseCase } from '../../application/services/importDbtProjectUseCase.js';
import type { ValidateDbtProjectImportUseCase } from '../../application/services/validateDbtProjectImportUseCase.js';

import {
  authorizeDbtProjectActions,
  parseDbtProjectFileScope,
  type DbtProjectFileRouteAuthDeps,
  type DbtProjectFileScopeQuery,
  type DbtImportActions,
} from './dbtProjectFileRouteAuthorization.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type DbtProjectImportRouteDeps = DbtProjectFileRouteAuthDeps & {
  readonly installPackages: Pick<InstallDbtProjectPackages, 'execute'>;
  readonly validateUseCase: Pick<ValidateDbtProjectImportUseCase, 'execute'>;
  readonly importUseCase: Pick<ImportDbtProjectUseCase, 'execute'>;
  readonly rateLimit: { readonly max: number; readonly timeWindow: number };
};

type ScopedAction<Input> = Readonly<{
  path: string;
  actions: DbtImportActions;
  schema: { safeParse: (body: unknown) => { success: false } | { success: true; data: Input } };
  service: { execute: (scope: WorkspaceStorageScope, command: Input) => Promise<unknown> };
}>;

export function registerDbtProjectImportRoutes(
  app: FastifyInstance,
  deps: DbtProjectImportRouteDeps
): void {
  const { workspaceFilesView, workspaceFilesSave } = AUTHORIZATION_ACTION;
  registerAction(app, deps, {
    path: RUNTIME_ROUTE_PATH.dbtProjectImportValidate,
    actions: [workspaceFilesView],
    schema: ValidateDbtProjectImportRequestSchema,
    service: deps.validateUseCase,
  });
  registerAction(app, deps, {
    path: RUNTIME_ROUTE_PATH.dbtProjectPackages,
    actions: [workspaceFilesView, workspaceFilesSave],
    schema: InstallDbtProjectPackagesCommandSchema,
    service: deps.installPackages,
  });
  registerAction(app, deps, {
    path: RUNTIME_ROUTE_PATH.dbtProjectImport,
    actions: [workspaceFilesSave],
    schema: DbtProjectImportCommandSchema,
    service: deps.importUseCase,
  });
}

function registerAction<Input>(
  app: FastifyInstance,
  deps: DbtProjectImportRouteDeps,
  action: ScopedAction<Input>
): void {
  app.post<{ Querystring: DbtProjectFileScopeQuery }>(
    action.path,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const query = parseDbtProjectFileScope(
        request.query,
        HTTP_ERROR_REASON.invalidDbtProjectImportRequest
      );
      if (!query.ok) {
        httpErrorTranslation.respond(reply, httpErrorTranslation.parse.issue(query.issue));
        return;
      }
      const access = await authorizeDbtProjectActions(request, reply, deps, {
        accessScope: query.value,
        actions: action.actions,
      });
      if (!access) return;
      const parsed = action.schema.safeParse(request.body);
      if (!parsed.success) return respondInvalidRequest(reply);
      try {
        reply.code(200).send(await action.service.execute(access.scope, parsed.data));
      } catch (error) {
        if (!respondImportError(reply, error)) throw error;
      }
    }
  );
}

const packageErrors = {
  conflict: { status: 409, reason: HTTP_ERROR_REASON.dbtPackagesConflict },
  unapproved: { status: 422, reason: HTTP_ERROR_REASON.dbtPackagesUnapproved },
  invalid: { status: 422, reason: HTTP_ERROR_REASON.dbtPackagesInvalid },
  unavailable: { status: 503, reason: HTTP_ERROR_REASON.dbtPackagesUnavailable },
} as const;

const errorTypes = {
  409: 'conflict',
  422: 'unprocessable_entity',
  503: 'service_unavailable',
} as const;

function respondInvalidRequest(reply: FastifyReply): void {
  httpErrorTranslation.respond(
    reply,
    httpErrorTranslation.parse.issue(
      badRequestIssue(HTTP_ERROR_REASON.invalidDbtProjectImportRequest, { target: 'body' })
    )
  );
}

function respondImportError(reply: FastifyReply, error: unknown): boolean {
  const mapped =
    error instanceof DbtPackageInstallationError
      ? packageErrors[error.reason]
      : mapImportError(error);
  if (!mapped) return false;
  reply.code(mapped.status).send({
    error: {
      type: errorTypes[mapped.status],
      reason: mapped.reason,
    },
  });
  return true;
}

function mapImportError(
  error: unknown
): { readonly status: 409 | 422; readonly reason: string } | null {
  if (error instanceof DbtProjectImportStaleReceiptError) {
    return { status: 409, reason: HTTP_ERROR_REASON.dbtProjectImportStaleReceipt };
  }
  if (error instanceof DbtProjectImportCanvasOccupiedError) {
    return { status: 409, reason: HTTP_ERROR_REASON.dbtProjectImportCanvasOccupied };
  }
  if (error instanceof DbtProjectImportAuthorityConflictError) {
    return { status: 409, reason: HTTP_ERROR_REASON.dbtProjectImportAuthorityConflict };
  }
  if (error instanceof DbtProjectImportIdempotencyMismatchError) {
    return { status: 409, reason: HTTP_ERROR_REASON.dbtProjectImportIdempotencyMismatch };
  }
  if (error instanceof DbtProjectImportInProgressError) {
    return { status: 409, reason: HTTP_ERROR_REASON.dbtProjectImportInProgress };
  }
  if (error instanceof DbtProjectImportRejectedError) {
    return { status: 422, reason: HTTP_ERROR_REASON.dbtProjectImportRejected };
  }
  if (error instanceof DbtProjectImportProjectionError) {
    return { status: 422, reason: HTTP_ERROR_REASON.dbtProjectImportProjectionFailed };
  }
  return null;
}
