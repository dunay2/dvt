/** Owned concern: adapt graph-derived dbt artifact publication to protected browser HTTP. */
import {
  GraphDbtWorkspaceArtifactPublicationResultSchema,
  GraphDbtWorkspacePublicationInputSchema,
} from '@dvt/contracts';

import {
  GraphDbtPublicationError,
  type IGraphDbtWorkspaceArtifactPublicationCommandPort,
} from '../../ports/graphDbtWorkspaceArtifactPublication';
import { sameWorkspaceScopeIdentity } from '../session/workspaceScopeSelectionPort';
import { ApiError, type ApiClient } from '../api/createApiClient';
import { readWorkspaceFilesScope } from '../workspace/workspaceFilesHttp';

const GRAPH_DBT_WORKSPACE_ARTIFACT_PUBLICATION_ENDPOINT =
  '/workspace/dbt/graph-artifacts/publications';

function publicationFailure(error: unknown): GraphDbtPublicationError {
  if (error instanceof GraphDbtPublicationError) return error;
  if (error instanceof ApiError) {
    switch (error.statusCode) {
      case 401:
      case 403:
        return new GraphDbtPublicationError('denied');
      case 409:
        return new GraphDbtPublicationError('stale');
      case 422:
        return new GraphDbtPublicationError('unsupported');
    }
  }
  return new GraphDbtPublicationError('unavailable');
}

function scopedCommand(
  request: Parameters<IGraphDbtWorkspaceArtifactPublicationCommandPort['publish']>[0]
) {
  const scope = readWorkspaceFilesScope();
  if ('nativeModel' in request && !sameWorkspaceScopeIdentity(scope, request.scope))
    throw new GraphDbtPublicationError('stale');
  const command = GraphDbtWorkspacePublicationInputSchema.parse(
    'nativeModel' in request ? { nativeModel: request.nativeModel } : request
  );
  return { scope, command };
}

export function createApiGraphDbtWorkspaceArtifactPublicationCommandPort(
  apiClient: ApiClient
): IGraphDbtWorkspaceArtifactPublicationCommandPort {
  return {
    async publish(request) {
      const { scope, command } = scopedCommand(request);
      try {
        const payload = await apiClient.postJson(
          GRAPH_DBT_WORKSPACE_ARTIFACT_PUBLICATION_ENDPOINT + '?' + new URLSearchParams(scope),
          command
        );
        if (!sameWorkspaceScopeIdentity(scope, readWorkspaceFilesScope()))
          throw new GraphDbtPublicationError('stale');
        return GraphDbtWorkspaceArtifactPublicationResultSchema.parse(payload);
      } catch (error) {
        throw publicationFailure(error);
      }
    },
  };
}
