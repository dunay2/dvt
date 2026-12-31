/** Owned concern: adapt ProjectDbtGraphFromFiles to the browser query port. */
import {
  CanvasAuthoringAuthorityBindingSchema,
  DBT_PROJECT_GRAPH_PROJECTION_FEATURE,
  DbtProjectGraphProjectionSchema,
} from '@dvt/contracts';

import type {
  DbtProjectFilesAuthorityBinding,
  IDbtProjectGraphQueryPort,
  DbtProjectGraphRead,
} from '../../ports/dbtProjectGraph';
import { readApiJsonResponse, unreadableApiResponse, type ApiClient } from '../api/createApiClient';

const DBT_PROJECT_GRAPH_ENDPOINT = '/workspace/dbt/graph';

function assertProjectionMatchesAuthority(
  binding: DbtProjectFilesAuthorityBinding,
  projection: ReturnType<typeof DbtProjectGraphProjectionSchema.parse>
): void {
  const projectedAuthority = projection.authorityBinding.authority;
  const sameCanvas = projection.authorityBinding.canvasId === binding.canvasId;
  const sameProject =
    projectedAuthority.kind === 'dbt-project-files' &&
    projectedAuthority.projectRoot === binding.authority.projectRoot;
  if (!sameCanvas || !sameProject) {
    throw new Error('ProjectDbtGraphFromFiles returned a projection for a different authority.');
  }
}

function buildDbtProjectGraphEndpoint(
  binding: DbtProjectFilesAuthorityBinding,
  scope: DbtProjectGraphRead['scope']
): string {
  const parsedBinding = CanvasAuthoringAuthorityBindingSchema.parse(binding);
  if (parsedBinding.authority.kind !== 'dbt-project-files') {
    throw new Error('ProjectDbtGraphFromFiles requires dbt-project-files authority.');
  }

  const { tenantId, projectId, environmentId } = scope;
  const query = new URLSearchParams({
    tenantId,
    projectId,
    environmentId,
    canvasId: parsedBinding.canvasId,
    projectRoot: parsedBinding.authority.projectRoot,
    projectionFeature: DBT_PROJECT_GRAPH_PROJECTION_FEATURE.analysisFiles,
  });
  return `${DBT_PROJECT_GRAPH_ENDPOINT}?${query.toString()}`;
}

export function createApiDbtProjectGraphQueryPort(apiClient: ApiClient): IDbtProjectGraphQueryPort {
  return {
    async getProjectGraph(authorityBinding, { scope, signal }) {
      const endpoint = buildDbtProjectGraphEndpoint(authorityBinding, scope);
      const response = await apiClient.requestRaw(endpoint, {
        method: 'GET',
        workspaceScope: scope,
        signal,
      });
      const payload = await readApiJsonResponse(endpoint, response);
      signal.throwIfAborted();
      const decoded = DbtProjectGraphProjectionSchema.safeParse(payload);
      if (!decoded.success) throw unreadableApiResponse(endpoint, response.status);
      const projection = decoded.data;
      assertProjectionMatchesAuthority(authorityBinding, projection);
      return projection;
    },
  };
}
