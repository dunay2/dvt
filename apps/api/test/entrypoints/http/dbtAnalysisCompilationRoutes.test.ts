import Fastify, { type FastifyInstance } from 'fastify';
import { describe, expect, it, vi, type Mock } from 'vitest';

import {
  DbtProjectFileAuthorityRequiredError,
  DbtProjectImportProjectionError,
} from '../../../src/application/ports/dbtProjectImport.js';
import { DbtAnalysisCompilationError } from '../../../src/application/services/dbt/CompileDbtAnalysis.js';
import { registerDbtAnalysisCompilationRoutes } from '../../../src/entrypoints/http/dbtAnalysisCompilationRoutes.js';

const request = {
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
} as const;
const path = '/workspace/dbt/analysis/compile';
const url = path + '?tenantId=tenant-a&projectId=project-a&environmentId=dev';
const scope = { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'dev' };

function harness(deny?: string): {
  app: FastifyInstance;
  authorize: Mock;
  execute: Mock;
  receipt: unknown;
} {
  const app = Fastify({ logger: false });
  const user = {
    principalId: 'reader',
    assertedTenantIds: ['tenant-a'],
    assertedProjectIds: ['project-a'],
  };
  const authorize = vi
    .fn()
    .mockImplementation((_user, requested) =>
      requested.action.name === deny
        ? { ok: false, reason: 'ACTION_NOT_GRANTED' }
        : { ok: true, context: { principal: user, scope: requested } }
    );
  const authenticateBearerToken = vi.fn().mockResolvedValue({ ok: true, principal: user });
  const receipt = {
    schemaVersion: 'dbt-compiled-analysis.v1',
    request,
    compiledSql: 'select 42',
    dependencyUniqueIds: [],
  };
  const execute = vi.fn().mockResolvedValue(receipt);
  registerDbtAnalysisCompilationRoutes(app, {
    authorizer: { authorize } as never,
    authenticator: { authenticateBearerToken } as never,
    rateLimit: { max: 100, timeWindow: 60_000 },
    query: { execute },
  });
  return { app, authorize, execute, receipt };
}

describe('CompileDbtAnalysis protected transport', () => {
  it('authorizes both scoped reads before compiling once', async () => {
    const { app, execute, receipt, authorize } = harness();
    const response = await app.inject({ method: 'POST', url, payload: request });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.json()).toEqual(receipt);
    expect(authorize.mock.calls.map(([, input]) => input.action.name)).toEqual([
      'workspace:graph-draft:view',
      'workspace:files:view',
    ]);
    expect(execute).toHaveBeenCalledExactlyOnceWith({ scope, request });
  });
  it.each(['workspace:graph-draft:view', 'workspace:files:view'])(
    'blocks missing %s',
    async (permission) => {
      const { app, execute } = harness(permission);
      const response = await app.inject({ method: 'POST', url, payload: request });
      expect(response.statusCode).toBe(403);
      expect(execute).not.toHaveBeenCalled();
    }
  );
  it('rejects missing scope and CLI parameters', async () => {
    const { app, execute } = harness();
    for (const input of [
      { url: path, payload: request },
      { url, payload: { ...request, selectors: ['+'] } },
    ]) {
      expect((await app.inject({ method: 'POST', ...input })).statusCode).toBe(400);
    }
    expect(execute).not.toHaveBeenCalled();
  });
  it.each([
    [new DbtAnalysisCompilationError('invalid'), 422],
    [new DbtAnalysisCompilationError('unavailable'), 503],
    [new DbtAnalysisCompilationError('stale'), 409],
    [new DbtProjectFileAuthorityRequiredError(), 409],
    [new DbtProjectImportProjectionError(), 409],
    [new Error('private-native-text'), 503],
  ] as const)('reports a safe failure %#', async (error, status) => {
    const { app, execute } = harness();
    execute.mockRejectedValue(error);
    const result = await app.inject({ method: 'POST', url, payload: request });
    expect(result.statusCode).toBe(status);
    expect(result.body).not.toContain('private-native-text');
    expect(result.body).not.toContain('compiledSql');
  });
});
