/** Adapt transport failures and verify receipt identity before returning SQL to Code. */
import { CompiledDbtAnalysisSchema, DbtCompileAnalysisRequestSchema } from '@dvt/contracts';

import type { DbtAnalysisRead, IDbtAnalysisQueryPort } from '../../ports/dbtAnalysis';
import { ApiError, type ApiClient } from '../api/createApiClient';
import {
  readGrantedWorkspaceScope,
  sameWorkspaceScopeIdentity,
} from '../session/workspaceScopeSelectionPort';

function readFailure(error: unknown): DbtAnalysisRead {
  if (!(error instanceof ApiError)) return { status: 'unavailable' };
  switch (error.statusCode) {
    case 401:
    case 403:
      return { status: 'denied' };
    case 409:
      return { status: 'stale' };
    case 422:
      return { status: 'invalid' };
    default:
      return { status: 'unavailable' };
  }
}

export function createApiDbtAnalysisQueryPort(api: ApiClient): IDbtAnalysisQueryPort {
  return {
    async compile(input) {
      try {
        const request = DbtCompileAnalysisRequestSchema.parse(input);
        const scope = readGrantedWorkspaceScope();
        const { tenantId, projectId, environmentId } = scope;
        const endpoint =
          '/workspace/dbt/analysis/compile?' +
          new URLSearchParams({ tenantId, projectId, environmentId });
        const data = await api.postJson(endpoint, request);
        if (!sameWorkspaceScopeIdentity(scope, readGrantedWorkspaceScope()))
          return { status: 'stale' };
        const receipt = CompiledDbtAnalysisSchema.safeParse(data);
        if (!receipt.success) return { status: 'unavailable' };
        if (JSON.stringify(request) !== JSON.stringify(receipt.data.request))
          return { status: 'stale' };
        return { status: 'compiled', result: receipt.data };
      } catch (error) {
        return readFailure(error);
      }
    },
  };
}
