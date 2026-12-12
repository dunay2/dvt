/** Owned concern: adapt the explicit warehouse Source physical rebind command to HTTP. */
import { RebindWarehouseSourceRequestSchema } from '@dvt/contracts';
import type { FastifyInstance, FastifyReply } from 'fastify';

import { AUTHORIZATION_ACTION } from '../../application/ports/accessDecision.js';
import type { IAuthenticator } from '../../application/ports/auth.js';
import {
  SourceObjectNotFoundError,
  UnsupportedSourceObjectImportError,
  WarehouseConnectionNotFoundError,
  WarehouseSourceDiscoveryFailedError,
} from '../../application/ports/warehouseSourceImport.js';
import {
  WarehouseSourceRebindBindingConflictError,
  WarehouseSourceRebindIdempotencyMismatchError,
  WarehouseSourceRebindNodeNotFoundError,
  WarehouseSourceRebindStaleRevisionError,
  WarehouseSourceRebindSchemaDriftError,
  WarehouseSourceRebindUnverifiedError,
} from '../../application/ports/warehouseSourceRebind.js';
import {
  WorkspaceFileBatchIdempotencyConflictError,
  WorkspaceFileNotFoundError,
  WorkspaceFileRevisionConflictError,
} from '../../application/ports/workspaceFiles.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';
import type { RebindWarehouseSourceUseCase } from '../../application/services/rebindWarehouseSourceUseCase.js';

import { authorizeExecutionScope } from './authorizeExecutionScope.js';
import { extractBearerToken } from './extractBearerToken.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { httpErrorTranslation } from './httpErrorTranslation.js';
import { badRequestIssue } from './routeParseIssue.js';
import {
  parseRequiredEnvironmentScope,
  type EnvironmentScopeQuery,
} from './routeParserPrimitives.js';
import { RUNTIME_ROUTE_PATH } from './runtimeRoutes.constants.js';

type SourceRebindParams = { readonly nodeId: string };

type SourceRebindBody = {
  readonly schemaVersion?: unknown;
  readonly connectionId?: unknown;
  readonly sourceObjectId?: unknown;
  readonly idempotencyKey?: unknown;
};

export type WarehouseSourceRebindRouteDeps = Readonly<{
  authenticator: IAuthenticator;
  authorizer: AuthorizeCommandScopeService;
  rebindSourceUseCase: RebindWarehouseSourceUseCase;
  rateLimit: { readonly max: number; readonly timeWindow: number };
}>;

export function registerWarehouseSourceRebindRoute(
  app: FastifyInstance,
  deps: WarehouseSourceRebindRouteDeps
): void {
  app.patch<{
    Params: SourceRebindParams;
    Querystring: EnvironmentScopeQuery;
    Body: SourceRebindBody;
  }>(
    RUNTIME_ROUTE_PATH.warehouseSourceRebind,
    { config: { rateLimit: deps.rateLimit } },
    async (request, reply) => {
      const scope = parseRequiredEnvironmentScope(request.query);
      if (!scope.ok) {
        httpErrorTranslation.respond(reply, httpErrorTranslation.parse.issue(scope.issue));
        return;
      }
      const auth = await authorizeExecutionScope({
        authenticator: deps.authenticator,
        authorizer: deps.authorizer,
        token: extractBearerToken(request.headers.authorization),
        requestId: request.id,
        requestedScope: {
          ...scope.value,
          action: AUTHORIZATION_ACTION.workspaceSourceImportRebind,
        },
      });
      if (!auth.ok) {
        httpErrorTranslation.respond(reply, auth.response);
        return;
      }
      const tag = request.headers['if-match'];
      if (!validRevisionTag(tag)) {
        reply
          .code(400)
          .send({ error: { type: 'bad_request', reason: 'invalid_source_rebind_revision' } });
        return;
      }
      const parsedBody = RebindWarehouseSourceRequestSchema.safeParse(request.body);
      if (!parsedBody.success || request.params.nodeId.trim().length === 0) {
        httpErrorTranslation.respond(
          reply,
          httpErrorTranslation.parse.issue(
            badRequestIssue(HTTP_ERROR_REASON.invalidBody, { target: 'body' })
          )
        );
        return;
      }

      try {
        reply.code(200).send(
          await deps.rebindSourceUseCase.execute({
            scope: {
              tenantId: scope.value.tenantId.value,
              projectId: scope.value.projectId.value,
              environmentId: scope.value.environmentId.value,
            },
            nodeId: request.params.nodeId,
            ...parsedBody.data,
            ...(tag === undefined ? {} : { expectedRevision: tag.slice(1, -1) }),
          })
        );
      } catch (error) {
        respondToRebindFailure(reply, error);
      }
    }
  );
}

function respondToRebindFailure(reply: FastifyReply, error: unknown): void {
  const failure = sourceFailures.find(([Failure]) => error instanceof Failure);
  if (failure) {
    const [, code, type, reason] = failure;
    reply.code(code).send({ error: { type, reason } });
    return;
  }
  if (error instanceof WorkspaceFileRevisionConflictError) {
    httpErrorTranslation.respond(reply, httpErrorTranslation.workspaceFiles.revisionConflict());
    return;
  }
  throw error;
}

const sourceFailures = [
  [
    WarehouseSourceRebindStaleRevisionError,
    412,
    'conflict',
    'workspace_source_rebind_stale_revision',
  ],
  [
    WarehouseSourceRebindNodeNotFoundError,
    404,
    'not_found',
    'warehouse_source_rebind_node_not_found',
  ],
  [WarehouseConnectionNotFoundError, 404, 'not_found', 'warehouse_connection_not_found'],
  [SourceObjectNotFoundError, 404, 'not_found', 'source_object_not_found'],
  [
    UnsupportedSourceObjectImportError,
    422,
    'unprocessable_entity',
    'unsupported_source_object_import',
  ],
  [
    WarehouseSourceDiscoveryFailedError,
    422,
    'unprocessable_entity',
    'warehouse_source_discovery_failed',
  ],
  [
    WarehouseSourceRebindSchemaDriftError,
    422,
    'unprocessable_entity',
    'warehouse_source_rebind_schema_drift',
  ],
  [
    WarehouseSourceRebindUnverifiedError,
    422,
    'unprocessable_entity',
    'warehouse_source_rebind_unverified',
  ],
  [WarehouseSourceRebindBindingConflictError, 409, 'conflict', 'workspace_source_rebind_conflict'],
  [WorkspaceFileNotFoundError, 409, 'conflict', 'workspace_source_rebind_conflict'],
  [
    WarehouseSourceRebindIdempotencyMismatchError,
    409,
    'conflict',
    'workspace_source_rebind_idempotency_mismatch',
  ],
  [
    WorkspaceFileBatchIdempotencyConflictError,
    409,
    'conflict',
    'workspace_source_rebind_idempotency_mismatch',
  ],
] as const;

function validRevisionTag(tag: string | undefined): boolean {
  return tag === undefined || /^"[A-Za-z0-9._:-]+"$/u.test(tag);
}
