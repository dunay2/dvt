/** Owned concern: adapt Transform row sample queries to the protected Canvas API rail. */
import { TransformDataSampleResponseSchema } from '@dvt/contracts';

import type { FrontendOperabilitySink } from '../../ports/frontendOperability';
import {
  CanvasTransformDataSampleFullJoinError,
  CanvasTransformDataSampleInvalidTextError,
  CanvasTransformDataSampleOutsideOutputPlanError,
  CanvasTransformDataSampleQueryError,
  type ICanvasTransformDataSampleQueryPort,
} from '../../ports/canvasDataSample';
import { ApiError, type ApiClient } from '../api/createApiClient';
import {
  createContractFailureEvent,
  recordFrontendOperabilityEvent,
} from '../operability/frontendOperabilityRecorder';
import {
  isWorkspaceHttpErrorEnvelope,
  readWorkspaceGraphDraftScope,
} from '../workspace/workspaceGraphDraftHttp';

const admissionErrors = new Map<string, new () => CanvasTransformDataSampleQueryError>([
  [
    CanvasTransformDataSampleOutsideOutputPlanError.reason,
    CanvasTransformDataSampleOutsideOutputPlanError,
  ],
  [CanvasTransformDataSampleFullJoinError.reason, CanvasTransformDataSampleFullJoinError],
  [CanvasTransformDataSampleInvalidTextError.reason, CanvasTransformDataSampleInvalidTextError],
]);

function previewQueryError(error: unknown): CanvasTransformDataSampleQueryError {
  if (error instanceof CanvasTransformDataSampleQueryError) return error;
  if (!(error instanceof ApiError) || error.statusCode !== 422)
    return new CanvasTransformDataSampleQueryError();
  if (!isWorkspaceHttpErrorEnvelope(error.responseBody))
    return new CanvasTransformDataSampleQueryError();
  const ErrorType = admissionErrors.get(error.responseBody.error.reason);
  return ErrorType == null ? new CanvasTransformDataSampleQueryError() : new ErrorType();
}

export function createApiCanvasTransformDataSampleQueryPort(
  apiClient: ApiClient,
  frontendOperabilitySink: FrontendOperabilitySink
): ICanvasTransformDataSampleQueryPort {
  return {
    previewTransformRows: async (input) => {
      const scope = readWorkspaceGraphDraftScope();
      const params = new URLSearchParams({
        tenantId: scope.tenantId,
        projectId: scope.projectId,
        environmentId: scope.environmentId,
        limit: String(input.limit),
      });
      if (input.relationId !== undefined) params.set('relationId', input.relationId);
      if (input.semanticPlanSha256 !== undefined)
        params.set('semanticPlanSha256', input.semanticPlanSha256);
      const endpoint = `/workspace/graph/canvases/${encodeURIComponent(input.canvasId)}/transforms/${encodeURIComponent(input.transformNodeId)}/data-sample?${params}`;
      try {
        const response = await apiClient.getJson(endpoint);
        const parsed = TransformDataSampleResponseSchema.safeParse(response);
        if (!parsed.success) {
          recordFrontendOperabilityEvent(
            frontendOperabilitySink,
            createContractFailureEvent('PreviewCanvasTransformRows', 'response-contract-rejected')
          );
          throw parsed.error;
        }
        return parsed.data;
      } catch (error) {
        throw previewQueryError(error);
      }
    },
  };
}
