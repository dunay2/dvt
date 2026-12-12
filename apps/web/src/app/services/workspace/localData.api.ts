/** HTTP adapter for authorized workspace capture and exact-generation reads. */
import {
  LocalDataCaptureReceiptV1Schema,
  LocalDataDatasetHeadsV1Schema,
  LocalDataGenerationManifestV1Schema,
  LocalDataPreviewPageRequestV1Schema,
  LocalDataPreviewPageV1Schema,
} from '@dvt/contracts';

import { LocalDataQueryError, type ILocalDataPort } from '../../ports/localData';
import { ApiError, type ApiClient } from '../api/createApiClient';
import { sameWorkspaceScopeIdentity } from '../session/workspaceScopeSelectionPort';

import { readGrantedWorkspaceHttpScope } from './workspaceHttpScope';

function errorReason(error: unknown): LocalDataQueryError {
  if (error instanceof LocalDataQueryError) return error;
  if (!(error instanceof ApiError)) return new LocalDataQueryError('unavailable');
  return new LocalDataQueryError(readTransportFailure(error));
}

const FAILURE_BY_STATUS = { 401: 'denied', 403: 'denied', 404: 'not-found' } as const;

function readTransportFailure(error: ApiError) {
  if (error.statusCode === 422) return readCaptureFailure(error.responseBody);
  const status = error.statusCode as keyof typeof FAILURE_BY_STATUS;
  return FAILURE_BY_STATUS[status] ?? 'unavailable';
}

function readCaptureFailure(response: unknown) {
  const body = response as { error?: { reason?: unknown } } | null;
  return body?.error?.reason === 'local_data_capture_budget' ? 'budget' : 'capture-failed';
}

async function scoped<T>(operation: (scope: URLSearchParams) => Promise<T>): Promise<T> {
  const workspace = readGrantedWorkspaceHttpScope();
  try {
    const result = await operation(new URLSearchParams(workspace));
    if (!sameWorkspaceScopeIdentity(workspace, readGrantedWorkspaceHttpScope())) {
      throw new LocalDataQueryError('stale');
    }
    return result;
  } catch (error) {
    throw errorReason(error);
  }
}

export function createApiLocalDataPort(api: ApiClient): ILocalDataPort {
  return {
    list: (signal) =>
      scoped(async (scope) =>
        LocalDataDatasetHeadsV1Schema.parse(
          await api.getJson(`/workspace/local-data/datasets?${scope}`, { signal })
        )
      ),
    capture: (command, signal) =>
      scoped(async (scope) => {
        const result = LocalDataCaptureReceiptV1Schema.parse(
          await api.postJson(`/workspace/local-data/captures?${scope}`, command, { signal })
        );
        assertCaptureIdentity(result.generation, command);
        return result;
      }),
    findCapture: (command, signal) =>
      scoped(async (scope) => {
        scope.set('localDatasetId', command.localDatasetId);
        const capture = encodeURIComponent(command.captureId);
        const result = LocalDataGenerationManifestV1Schema.parse(
          await api.getJson(`/workspace/local-data/captures/${capture}?${scope}`, { signal })
        );
        assertCaptureIdentity(result, command);
        return result;
      }),
    preview: (input, signal) =>
      scoped(async (scope) => {
        const page = LocalDataPreviewPageRequestV1Schema.parse(input);
        scope.set('limit', String(page.limit));
        scope.set('offset', String(page.offset));
        const result = LocalDataPreviewPageV1Schema.parse(
          await api.getJson(
            `/workspace/local-data/datasets/${page.localDatasetId}/generations/${page.generationId}/rows?${scope}`,
            { signal }
          )
        );
        assertPreviewIdentity(result, page);
        return result;
      }),
  };
}

function assertPreviewIdentity(
  result: ReturnType<typeof LocalDataPreviewPageV1Schema.parse>,
  page: ReturnType<typeof LocalDataPreviewPageRequestV1Schema.parse>
): void {
  if (result.generation.generationId !== page.generationId) throw new LocalDataQueryError('stale');
  if (result.generation.localDatasetId !== page.localDatasetId)
    throw new LocalDataQueryError('stale');
  if (result.rows.length > page.limit) throw new LocalDataQueryError('stale');
}

function assertCaptureIdentity(
  actual: { localDatasetId: string; captureId: string },
  expected: { localDatasetId: string; captureId: string }
): void {
  if (
    actual.captureId !== expected.captureId ||
    actual.localDatasetId !== expected.localDatasetId
  ) {
    throw new LocalDataQueryError('stale');
  }
}
