/** Route all managed Git requests through the currently granted workspace scope. */
import { DbtProjectGitConflict } from '../../ports/dbtProjectGit';
import type {
  IWorkspaceFileHistoryQueryPort,
  IWorkspaceFileVersionCommandPort,
  WorkspaceFileVersionScope,
} from '../../ports/workspace';
import { ApiError, type ApiClient } from '../api/createApiClient';
import { readWorkspaceFilesScope } from './workspaceFilesHttp';
import {
  buildWorkspaceFileHistoryEndpoint,
  buildDbtProjectStatusEndpoint,
} from './workspaceFileHistoryHttp';

export function createApiWorkspaceFileHistoryQueryPort(
  apiClient: ApiClient
): IWorkspaceFileHistoryQueryPort {
  return {
    getDbtProjectGitStatus: async ({ path, scope }) =>
      apiClient.getJson(buildDbtProjectStatusEndpoint(path, requireFileHistoryScope(scope))),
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
    commitFileVersion: async ({ path, scope, ...request }) => {
      const endpoint = buildWorkspaceFileHistoryEndpoint(path, requireFileHistoryScope(scope));
      try {
        return await apiClient.postJson(endpoint, request);
      } catch (error) {
        if (!request.dbtProject) throw error;
        if (error instanceof ApiError && error.statusCode === 409)
          throw new DbtProjectGitConflict();
        throw error;
      }
    },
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
  return expected.dbtProjectRoot === undefined
    ? actual
    : { ...actual, dbtProjectRoot: expected.dbtProjectRoot };
}
