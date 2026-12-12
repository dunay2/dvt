/** Owned concern: adapt workspace capability ports to protected API rails. */
import {
  CanvasAuthoringAuthorityResolutionSchema,
  ImportSourceObjectsResultV2Schema,
  SourceObjectCatalogResponseSchema,
  SourceDataSampleResponseSchema,
  TestWarehouseConnectionResultSchema,
  WarehouseConnectionListSchema,
  WarehouseConnectionSchema,
  WorkspaceDirectoryPageSchema,
  parseWorkspaceGraphDraftReadResponse,
} from '@dvt/contracts';

import type {
  FileContent,
  IWarehouseSourceImportPort,
  IWarehouseSourceDataSampleQueryPort,
  IWorkspaceAdminReadPort,
  IWorkspaceDiffQueryPort,
  IWorkspaceFileContentCommandPort,
  IWorkspaceFileHistoryQueryPort,
  IWorkspaceFileVersionCommandPort,
  WorkspaceFileVersionScope,
  IWorkspaceFileDirectoryQueryPort,
  IWorkspaceFilesQueryPort,
  IWorkspaceGraphSnapshotQueryPort,
  PostgresTransformSqlDiagnostic,
  PostgresTransformSqlValidationResult,
  SaveWorkspaceFileContentInput,
  WorkspaceFileEntry,
  WorkspaceFileSaveReceipt,
  WorkspaceGraphSnapshot,
} from '../../ports/workspace';
import type { FrontendOperabilitySink } from '../../ports/frontendOperability';
import type { DiffChange } from '../../types/dbt';
import { ApiError, type ApiClient } from '../api/createApiClient';
import {
  createContractFailureEvent,
  recordFrontendOperabilityEvent,
} from '../operability/frontendOperabilityRecorder';
import {
  WorkspaceApiCapabilityUnsupportedError,
  WarehouseSourceDataSampleQueryError,
  WorkspaceFileLoadError,
  WorkspaceFileRevisionConflictError,
  type WorkspaceApiUnsupportedCapability,
  type WorkspaceApiUnsupportedRail,
} from './workspaceErrors';
import {
  buildWorkspaceDiffChangesEndpoint,
  readWorkspaceDiffChangesScope,
} from './workspaceDiffChangesHttp';
import {
  buildWorkspaceFileContentEndpoint,
  buildWorkspaceFilesEndpoint,
  readWorkspaceFilesScope,
  WORKSPACE_FILES_HTTP_ERROR_REASON,
} from './workspaceFilesHttp';
import { buildWorkspaceFileHistoryEndpoint } from './workspaceFileHistoryHttp';
import {
  buildWorkspaceGraphDraftEndpoint,
  createRequestFailedApiError,
  isWorkspaceHttpErrorEnvelope,
  parseJsonResponse,
  readWorkspaceGraphDraftScope,
} from './workspaceGraphDraftHttp';
import { requestSourceRebind } from './warehouseSourceRebindHttp';
import { projectWorkspaceGraphDraftReadResponseSnapshot } from './workspaceGraphDraftSnapshotProjection';

function isWorkspaceFileNotFoundApiError(error: ApiError): boolean {
  if (!isWorkspaceHttpErrorEnvelope(error.responseBody)) {
    return false;
  }

  return (
    error.responseBody.error.type === 'not_found' &&
    error.responseBody.error.reason === WORKSPACE_FILES_HTTP_ERROR_REASON.fileNotFound
  );
}

function isWorkspaceFileRevisionConflictApiError(error: ApiError): boolean {
  return (
    isWorkspaceHttpErrorEnvelope(error.responseBody) &&
    error.responseBody.error.type === 'conflict' &&
    error.responseBody.error.reason === WORKSPACE_FILES_HTTP_ERROR_REASON.revisionConflict
  );
}

async function getWorkspaceGraphSnapshot(apiClient: ApiClient): Promise<WorkspaceGraphSnapshot> {
  const endpoint = buildWorkspaceGraphDraftEndpoint(readWorkspaceGraphDraftScope());
  const response = await apiClient.requestRaw(endpoint, {
    method: 'GET',
  });
  const responseBody = await parseJsonResponse(response);

  if (response.status !== 200 && response.status !== 404) {
    throw createRequestFailedApiError(endpoint, response.status, responseBody);
  }

  const draftResponse = parseWorkspaceGraphDraftReadResponse(responseBody);
  if (draftResponse.kind === 'not_found') {
    return {
      nodes: [],
      edges: [],
      authoringAuthority: {
        kind: 'unresolved',
        reason: 'missing_authority',
        canvasId: null,
      },
    };
  }

  return projectWorkspaceGraphDraftReadResponseSnapshot(draftResponse);
}

function rejectUnsupportedApiWorkspaceCapability(
  capability: WorkspaceApiUnsupportedCapability,
  rail: WorkspaceApiUnsupportedRail
): Promise<never> {
  return Promise.reject(new WorkspaceApiCapabilityUnsupportedError(capability, rail));
}

export function createApiWorkspaceGraphSnapshotQueryPort(
  apiClient: ApiClient
): IWorkspaceGraphSnapshotQueryPort {
  return {
    getGraphSnapshot: () => getWorkspaceGraphSnapshot(apiClient),
  };
}

export function createApiWorkspaceDiffQueryPort(apiClient: ApiClient): IWorkspaceDiffQueryPort {
  return {
    getDiffChanges: () =>
      apiClient.getJson<DiffChange[]>(
        buildWorkspaceDiffChangesEndpoint(readWorkspaceDiffChangesScope())
      ),
  };
}

export function createApiWorkspaceFileHistoryQueryPort(
  apiClient: ApiClient
): IWorkspaceFileHistoryQueryPort {
  return {
    getFileHistory: async (path, before, scope) =>
      apiClient.getJson(
        buildWorkspaceFileHistoryEndpoint(path, requireFileHistoryScope(scope), { before })
      ),
    getFileVersionContent: async (path, revision, scope) =>
      apiClient.getJson(
        buildWorkspaceFileHistoryEndpoint(path, requireFileHistoryScope(scope), { revision })
      ),
  };
}

export function createApiWorkspaceFileVersionCommandPort(
  apiClient: ApiClient
): IWorkspaceFileVersionCommandPort {
  return {
    commitFileVersion: async ({ path, scope, ...request }) =>
      apiClient.postJson(
        buildWorkspaceFileHistoryEndpoint(path, requireFileHistoryScope(scope)),
        request
      ),
  };
}

function requireFileHistoryScope(expected?: WorkspaceFileVersionScope): WorkspaceFileVersionScope {
  const actual = readWorkspaceFilesScope();
  if (!expected) return actual;
  for (const key of ['tenantId', 'projectId', 'environmentId'] as const) {
    if (expected[key] !== actual[key]) {
      throw new Error('Workspace file version request belongs to a retired scope');
    }
  }
  return actual;
}

export function createApiWorkspaceAdminReadPort(): IWorkspaceAdminReadPort {
  return {
    getRoles: () =>
      rejectUnsupportedApiWorkspaceCapability('workspace.adminRoles', 'ListAdminRoles'),
    getAuditLog: () =>
      rejectUnsupportedApiWorkspaceCapability('workspace.adminAuditLog', 'ListAdminAuditLog'),
  };
}

function buildWarehouseConnectionsEndpoint(): string {
  const scope = readWorkspaceGraphDraftScope();
  return `/workspace/warehouse/connections?tenantId=${encodeURIComponent(
    scope.tenantId
  )}&projectId=${encodeURIComponent(scope.projectId)}&environmentId=${encodeURIComponent(
    scope.environmentId
  )}`;
}

function buildWarehouseConnectionSourceObjectsEndpoint(
  connectionId: string,
  request: Parameters<IWarehouseSourceImportPort['listSourceObjectCatalog']>[1]
): string {
  const scope = readWorkspaceGraphDraftScope();
  const params = new URLSearchParams({
    tenantId: scope.tenantId,
    projectId: scope.projectId,
    environmentId: scope.environmentId,
    kind: request.kind,
    limit: String(request.limit),
  });
  if ('catalog' in request) params.set('catalog', request.catalog);
  if ('schema' in request) params.set('schema', request.schema);
  if ('name' in request) params.set('name', request.name);
  if (request.cursor) params.set('cursor', request.cursor);
  return `/workspace/warehouse/connections/${encodeURIComponent(connectionId)}/objects?${params}`;
}

function buildWarehouseConnectionSourceDataSampleEndpoint(
  connectionId: string,
  objectId: string,
  limit: number,
  expectedPublicationToken?: string
): string {
  const scope = readWorkspaceGraphDraftScope();
  const params = new URLSearchParams({
    tenantId: scope.tenantId,
    projectId: scope.projectId,
    environmentId: scope.environmentId,
    objectId,
    limit: String(limit),
  });
  if (expectedPublicationToken != null) {
    params.set('expectedPublicationToken', expectedPublicationToken);
  }
  return `/workspace/warehouse/connections/${encodeURIComponent(connectionId)}/source-data-sample?${params}`;
}

function buildWarehouseConnectionEndpoint(connectionId: string): string {
  const scope = readWorkspaceGraphDraftScope();
  return `/workspace/warehouse/connections/${encodeURIComponent(
    connectionId
  )}?tenantId=${encodeURIComponent(scope.tenantId)}&projectId=${encodeURIComponent(
    scope.projectId
  )}&environmentId=${encodeURIComponent(scope.environmentId)}`;
}

function buildWarehouseConnectionTestEndpoint(connectionId: string): string {
  const scope = readWorkspaceGraphDraftScope();
  return `/workspace/warehouse/connections/${encodeURIComponent(
    connectionId
  )}/test?tenantId=${encodeURIComponent(scope.tenantId)}&projectId=${encodeURIComponent(
    scope.projectId
  )}&environmentId=${encodeURIComponent(scope.environmentId)}`;
}

function buildWarehouseSourcesImportEndpoint(): string {
  const scope = readWorkspaceGraphDraftScope();
  return `/workspace/sources/import?tenantId=${encodeURIComponent(
    scope.tenantId
  )}&projectId=${encodeURIComponent(scope.projectId)}&environmentId=${encodeURIComponent(
    scope.environmentId
  )}`;
}

function buildWarehousePostgresSqlValidationEndpoint(): string {
  const scope = readWorkspaceGraphDraftScope();
  return `/workspace/warehouse/sql-validation?tenantId=${encodeURIComponent(
    scope.tenantId
  )}&projectId=${encodeURIComponent(scope.projectId)}&environmentId=${encodeURIComponent(
    scope.environmentId
  )}`;
}

export function createApiWarehouseSourceImportPort(
  apiClient: ApiClient,
  frontendOperabilitySink: FrontendOperabilitySink
): IWarehouseSourceImportPort {
  return {
    listWarehouseConnections: async () =>
      WarehouseConnectionListSchema.parse(
        await apiClient.getJson(buildWarehouseConnectionsEndpoint())
      ),
    listSourceObjectCatalog: async (connectionId, request) => {
      const response = await apiClient.getJson(
        buildWarehouseConnectionSourceObjectsEndpoint(connectionId, request)
      );
      const parsed = SourceObjectCatalogResponseSchema.safeParse(response);
      if (!parsed.success) {
        recordFrontendOperabilityEvent(
          frontendOperabilitySink,
          createContractFailureEvent(
            'ListWarehouseConnectionSourceObjects',
            'response-contract-rejected'
          )
        );
        throw parsed.error;
      }

      return parsed.data;
    },
    createWarehouseConnection: async (input) =>
      WarehouseConnectionSchema.parse(
        await apiClient.postJson(buildWarehouseConnectionsEndpoint(), input)
      ),
    renameWarehouseConnection: async (connectionId, input) => {
      const endpoint = buildWarehouseConnectionEndpoint(connectionId);
      const response = await apiClient.requestRaw(endpoint, { method: 'PATCH', jsonBody: input });
      const responseBody = await parseJsonResponse(response);
      if (!response.ok) {
        throw createRequestFailedApiError(endpoint, response.status, responseBody);
      }
      return WarehouseConnectionSchema.parse(responseBody);
    },
    testWarehouseConnection: async (connectionId) =>
      TestWarehouseConnectionResultSchema.parse(
        await apiClient.postJson(buildWarehouseConnectionTestEndpoint(connectionId), {})
      ),
    validatePostgresTransformSql: async (input) =>
      parsePostgresTransformSqlValidationResult(
        await apiClient.postJson(buildWarehousePostgresSqlValidationEndpoint(), input)
      ),
    rebindSource: (input) => requestSourceRebind(apiClient, readWorkspaceGraphDraftScope(), input),
    importSources: async (input) =>
      ImportSourceObjectsResultV2Schema.parse(
        await apiClient.postJson(buildWarehouseSourcesImportEndpoint(), input)
      ),
  };
}

function parsePostgresTransformSqlValidationResult(
  value: unknown
): PostgresTransformSqlValidationResult {
  if (!isRecord(value)) {
    throw new TypeError('PostgreSQL SQL validation response is invalid.');
  }
  if (value.status === 'valid') {
    return { status: 'valid' };
  }
  return parsePostgresTransformSqlFailure(value);
}

function parsePostgresTransformSqlFailure(
  value: Readonly<Record<string, unknown>>
): PostgresTransformSqlValidationResult {
  if (value.status !== 'invalid' && value.status !== 'unavailable')
    throw new TypeError('PostgreSQL SQL validation response is invalid.');
  if (!Array.isArray(value.diagnostics))
    throw new TypeError('PostgreSQL SQL validation response is invalid.');
  if (!value.diagnostics.every(isPostgresTransformSqlDiagnostic))
    throw new TypeError('PostgreSQL SQL validation response is invalid.');
  return {
    status: value.status,
    diagnostics: value.diagnostics,
  };
}

function isPostgresTransformSqlDiagnostic(value: unknown): value is PostgresTransformSqlDiagnostic {
  return (
    isRecord(value) &&
    POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODES.has(String(value.code)) &&
    POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_SOURCES.has(String(value.source)) &&
    typeof value.message === 'string' &&
    (value.startOffset === undefined || typeof value.startOffset === 'number') &&
    (value.endOffset === undefined || typeof value.endOffset === 'number')
  );
}

const POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODES = new Set([
  'sql_required',
  'syntax_error',
  'multiple_statements',
  'unsupported_statement',
  'undefined_table',
  'undefined_column',
  'postgres_error',
  'connection_unavailable',
]);

const POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_SOURCES = new Set([
  'policy',
  'parser',
  'postgres',
  'connection',
]);

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}

export function createApiWarehouseSourceDataSampleQueryPort(
  apiClient: ApiClient,
  frontendOperabilitySink: FrontendOperabilitySink
): IWarehouseSourceDataSampleQueryPort {
  return {
    previewSourceObjectRows: async (input) => {
      const endpoint = buildWarehouseConnectionSourceDataSampleEndpoint(
        input.connectionId,
        input.objectId,
        input.limit,
        input.expectedPublicationToken
      );
      try {
        const response = await apiClient.getJson(endpoint);
        const parsed = SourceDataSampleResponseSchema.safeParse(response);
        if (!parsed.success) {
          recordFrontendOperabilityEvent(
            frontendOperabilitySink,
            createContractFailureEvent(
              'PreviewWarehouseSourceObjectRows',
              'response-contract-rejected'
            )
          );
          throw parsed.error;
        }
        return parsed.data;
      } catch (error) {
        return rethrowSourceDataSampleError(error);
      }
    },
  };
}

function rethrowSourceDataSampleError(error: unknown): never {
  if (!(error instanceof ApiError)) throw error;
  if (!isWorkspaceHttpErrorEnvelope(error.responseBody)) throw error;
  const reasons = {
    warehouse_connection_not_found: 'connection_not_found',
    source_object_not_found: 'source_object_not_found',
    warehouse_source_data_sample_failed: 'unavailable',
    warehouse_source_publication_changed: 'publication_changed',
  } as const;
  const reason = reasons[error.responseBody.error.reason as keyof typeof reasons];
  if (reason == null) throw error;
  throw new WarehouseSourceDataSampleQueryError(reason);
}

export function createApiWorkspaceFileDirectoryQueryPort(
  apiClient: ApiClient
): IWorkspaceFileDirectoryQueryPort {
  return {
    listDirectoryPage: async (request, scope) => {
      const result = await apiClient.getJson<unknown>(buildWorkspaceFilesEndpoint(scope, request));
      return WorkspaceDirectoryPageSchema.parse(result);
    },
  };
}

export function createApiWorkspaceFilesQueryPort(apiClient: ApiClient): IWorkspaceFilesQueryPort {
  return {
    listFiles: () =>
      apiClient.getJson<WorkspaceFileEntry[]>(
        buildWorkspaceFilesEndpoint(readWorkspaceFilesScope())
      ),
    getFileContent: async (path) => {
      try {
        const file = await apiClient.getJson<FileContent>(
          buildWorkspaceFileContentEndpoint(path, readWorkspaceFilesScope())
        );
        return file.authoringAuthority === undefined
          ? file
          : {
              ...file,
              authoringAuthority: CanvasAuthoringAuthorityResolutionSchema.parse(
                file.authoringAuthority
              ),
            };
      } catch (error) {
        if (error instanceof ApiError && isWorkspaceFileNotFoundApiError(error)) {
          throw new WorkspaceFileLoadError('not_found', path);
        }

        throw error;
      }
    },
  };
}

export function createApiWorkspaceFileContentCommandPort(
  apiClient: ApiClient
): IWorkspaceFileContentCommandPort {
  return {
    saveFileContent: async (input) => {
      const { path, ...request } = input;
      try {
        return await apiClient.postJson<
          Omit<SaveWorkspaceFileContentInput, 'path'>,
          WorkspaceFileSaveReceipt
        >(buildWorkspaceFileContentEndpoint(path, readWorkspaceFilesScope()), request);
      } catch (error) {
        if (error instanceof ApiError && isWorkspaceFileRevisionConflictApiError(error)) {
          throw new WorkspaceFileRevisionConflictError(path);
        }
        throw error;
      }
    },
  };
}
