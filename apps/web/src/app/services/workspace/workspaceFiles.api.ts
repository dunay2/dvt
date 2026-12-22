/** Read workspace files and translate conditional mutation failures at the HTTP boundary. */
import {
  CanvasAuthoringAuthorityResolutionSchema,
  flowViewName,
  WorkspaceDirectoryPageSchema,
} from '@dvt/contracts';
import { z } from 'zod';

import type {
  FileContent,
  IFlowViewRemovalCommandPort,
  IWorkspaceFileContentCommandPort,
  IWorkspaceFileDirectoryQueryPort,
  IWorkspaceFilesQueryPort,
  SaveWorkspaceFileContentInput,
  WorkspaceFileEntry,
  WorkspaceFileSaveReceipt,
} from '../../ports/workspace';
import { ApiError, readApiJsonResponse, type ApiClient } from '../api/createApiClient';
import { WorkspaceFileLoadError, WorkspaceFileRevisionConflictError } from './workspaceErrors';
import {
  buildWorkspaceFileContentEndpoint,
  buildWorkspaceFilesEndpoint,
  readWorkspaceFilesScope,
  WORKSPACE_FILES_HTTP_ERROR_REASON,
} from './workspaceFilesHttp';
import { isWorkspaceHttpErrorEnvelope } from './workspaceGraphDraftHttp';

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

function failMutation(path: string, error: unknown): never {
  if (error instanceof ApiError && isWorkspaceFileRevisionConflictApiError(error)) {
    throw new WorkspaceFileRevisionConflictError(path);
  }
  throw error;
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
        return failMutation(path, error);
      }
    },
  };
}

const deletionReceipt = z
  .object({
    kind: z.literal('deleted'),
    path: z.string(),
    contentSha256: z.string(),
  })
  .strict();

function assertDeleted(value: unknown, path: string, digest: string): void {
  const receipt = deletionReceipt.safeParse(value);
  if (!receipt.success) throw new Error('Unconfirmed Flow view removal');
  if (receipt.data.path !== path || receipt.data.contentSha256 !== digest)
    throw new Error('Unconfirmed Flow view removal');
}

export function createApiFlowViewRemovalCommandPort(
  apiClient: ApiClient
): IFlowViewRemovalCommandPort {
  return {
    deleteFlowView: async ({ path, scope, digest }) => {
      if (!flowViewName(path)) throw new Error('Invalid Flow view name');
      const endpoint = buildWorkspaceFileContentEndpoint(path, readWorkspaceFilesScope(scope));
      try {
        const response = await apiClient.requestRaw(endpoint, {
          method: 'DELETE',
          jsonBody: { expectedRevision: { kind: 'content_sha256', value: digest } },
        });
        assertDeleted(await readApiJsonResponse(endpoint, response), path, digest);
      } catch (error) {
        return failMutation(path, error);
      }
    },
  };
}
