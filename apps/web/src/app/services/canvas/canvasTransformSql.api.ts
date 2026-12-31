/** Adapt SQL inspection identities to the protected server-owned projection query. */
import {
  TransformSqlProjectionRequestSchema,
  TransformSqlProjectionResponseSchema,
  type TransformSqlProjectionRequest,
  type TransformSqlProjectionResponse,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';
import {
  CanvasTransformSqlQueryError,
  type ICanvasTransformSqlQueryPort,
} from '../../ports/canvasTransformSql';
import type { FrontendOperabilitySink } from '../../ports/frontendOperability';
import type { ApiClient } from '../api/createApiClient';
import {
  createContractFailureEvent,
  recordFrontendOperabilityEvent,
} from '../operability/frontendOperabilityRecorder';
import { readWorkspaceGraphDraftScope } from '../workspace/workspaceGraphDraftHttp';

import { createApiPostgresExperimentPort } from './canvasPostgresExperiment.api';
import { createApiCanvasPostgresPlanPort, transformSqlPath } from './canvasPostgresPlan.api';

function matchesInspection(
  input: TransformSqlProjectionRequest,
  result: TransformSqlProjectionResponse,
  scope: WorkspaceGraphDraftScope
): boolean {
  const { presentation } = result;
  if (result.canvasId !== input.canvasId || result.transformNodeId !== input.transformNodeId)
    return false;
  if (
    result.semanticPlanSha256 !== input.semanticPlanSha256 ||
    result.relationId !== input.relationId
  )
    return false;
  return matchesPresentation(input.presentation, presentation, scope);
}

function matchesPresentation(
  mode: TransformSqlProjectionRequest['presentation'],
  presentation: TransformSqlProjectionResponse['presentation'],
  scope: WorkspaceGraphDraftScope
): boolean {
  if (mode === undefined) return presentation === undefined;
  if (presentation?.status === 'view_projection') return mode === 'readable';
  if (presentation?.status !== 'rewritten') return presentation !== undefined;
  if (mode === 'readable') return !presentation.comparison;
  const observed = presentation.comparison?.scope;
  return (
    observed?.tenantId === scope.tenantId &&
    observed.projectId === scope.projectId &&
    observed.environmentId === scope.environmentId
  );
}

export function createApiCanvasTransformSqlQueryPort(
  apiClient: ApiClient,
  frontendOperabilitySink: FrontendOperabilitySink
): ICanvasTransformSqlQueryPort {
  return {
    plans: createApiCanvasPostgresPlanPort(apiClient),
    experiments: createApiPostgresExperimentPort(apiClient),
    async projectTransformSql(input) {
      try {
        TransformSqlProjectionRequestSchema.parse(input);
        const scope = readWorkspaceGraphDraftScope();
        const params = new URLSearchParams({
          ...scope,
          semanticPlanSha256: input.semanticPlanSha256,
          ...(input.relationId === undefined ? {} : { relationId: input.relationId }),
          ...(input.presentation === undefined ? {} : { presentation: input.presentation }),
        });
        const endpoint = `${transformSqlPath(input)}?${params}`;
        const response = await apiClient.getJson(endpoint);
        const parsed = TransformSqlProjectionResponseSchema.safeParse(response);
        if (!parsed.success || !matchesInspection(input, parsed.data, scope)) {
          recordFrontendOperabilityEvent(
            frontendOperabilitySink,
            createContractFailureEvent('ProjectCanvasTransformSql', 'response-contract-rejected')
          );
          throw new CanvasTransformSqlQueryError();
        }
        return parsed.data;
      } catch {
        throw new CanvasTransformSqlQueryError();
      }
    },
  };
}
