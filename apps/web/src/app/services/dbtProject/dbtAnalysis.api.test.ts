// @vitest-environment jsdom

import { DbtCompileAnalysisRequestSchema } from '@dvt/contracts';
import { beforeEach, describe, it, expect } from 'vitest';

import type { DbtAnalysisRead } from '../../ports/dbtAnalysis';
import { ApiError } from '../api/createApiClient';
import { createApiClientHarness } from '../workspace/workspaceApiClient.test.harness';
import {
  buildWorkspaceScope,
  installWorkspaceScopeHarness,
  setWorkspaceScope,
} from '../workspace/workspaceScope.test.harness';
import { createApiDbtAnalysisQueryPort } from './dbtAnalysis.api';

installWorkspaceScopeHarness();
const request = DbtCompileAnalysisRequestSchema.parse({
  schemaVersion: 'dbt-compile-analysis-request.v1',
  canvasId: 'canvas-orders',
  projectRoot: 'analytics',
  contentSetSha256: 'a'.repeat(64),
  analysisSha256: 'b'.repeat(64),
  uniqueId: 'analysis.analytics.review',
  originalFilePath: 'analyses/review.sql',
  fileSha256: 'c'.repeat(64),
  targetName: 'production',
  connectionId: 'execution-warehouse',
});
const response = {
  schemaVersion: 'dbt-compiled-analysis.v1',
  request,
  compiledSql: 'select 42',
  dependencyUniqueIds: ['model.analytics.orders'],
};

function fixture(): {
  postJson: ReturnType<typeof createApiClientHarness>['postJson'];
  compile: () => Promise<DbtAnalysisRead>;
} {
  const { apiClient, postJson } = createApiClientHarness();
  const api = createApiDbtAnalysisQueryPort(apiClient);
  return { postJson, compile: () => api.compile(request) };
}

describe('standalone dbt analysis read', () => {
  beforeEach(() => setWorkspaceScope(buildWorkspaceScope()));
  it('requests exactly the saved revision in the granted environment', async () => {
    const { postJson, compile } = fixture();
    postJson.mockResolvedValue(response);
    await expect(compile()).resolves.toEqual({ status: 'compiled', result: response });
    const { tenantId, projectId, environmentId } = buildWorkspaceScope();
    expect(postJson).toHaveBeenCalledExactlyOnceWith(
      '/workspace/dbt/analysis/compile?' +
        new URLSearchParams({ tenantId, projectId, environmentId }),
      request
    );
  });
  it('rejects late outcomes after a project switch', async () => {
    const { postJson, compile } = fixture();
    postJson.mockResolvedValue(response);
    const pending = compile();
    setWorkspaceScope(buildWorkspaceScope({ projectId: 'other' }));
    await expect(pending).resolves.toEqual({ status: 'stale' });
  });
  it.each([
    { uniqueId: 'analysis.analytics.other' },
    { fileSha256: '7'.repeat(64) },
    { targetName: 'dev' },
    { connectionId: 'foreign' },
  ])('rejects evidence for a different request %#', async (patch) => {
    const { postJson, compile } = fixture();
    postJson.mockResolvedValue({ ...response, request: { ...request, ...patch } });
    await expect(compile()).resolves.toEqual({ status: 'stale' });
  });
  it.each([
    [409, 'stale'],
    [422, 'invalid'],
    [503, 'unavailable'],
    [403, 'denied'],
  ] as const)('maps HTTP %s outside the editor', async (statusCode, status) => {
    const { postJson, compile } = fixture();
    postJson.mockRejectedValue(
      new ApiError({
        message: 'provider private',
        endpoint: 'private',
        statusCode,
        category: 'client',
      })
    );
    await expect(compile()).resolves.toEqual({ status });
  });
});
