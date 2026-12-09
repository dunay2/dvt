// @vitest-environment jsdom
/** Prove SQL remains in POST bodies and every response belongs to the current scoped buffer. */
import { describe, expect, it, vi } from 'vitest';
import { ModelSqlCompilationRequestSchema } from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import { createApiClientHarness } from '../workspace/workspaceApiClient.test.harness';
import {
  buildWorkspaceScope,
  installWorkspaceScopeHarness,
  setWorkspaceScope,
} from '../workspace/workspaceScope.test.harness';
import { ApiError } from '../api/createApiClient';
import { createApiCanvasModelSqlQueryPort } from './canvasModelSql.api';

installWorkspaceScopeHarness();
const target = { canvasId: 'canvas/one', transformNodeId: 'model/one' };
const input = ModelSqlCompilationRequestSchema.parse({
  ...target,
  draftRevision: 'r1',
  contextSha256: 'a'.repeat(64),
  sql: 'SELECT country FROM client',
});
const invalid = {
  schemaVersion: 'canvas-model-sql-compilation.v1',
  ...target,
  draftRevision: input.draftRevision,
  contextSha256: input.contextSha256,
  sqlSha256: sha256HexUtf8(input.sql),
  status: 'invalid',
  diagnostics: [{ code: 'unknown_input', source: 'binding', message: 'Input is unavailable.' }],
};
describe('Model SQL transport', () => {
  it('uses protected scope and the exact SQL body without putting SQL in a URL', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const { apiClient, postJson } = createApiClientHarness({
      postJson: async <T, R>(_endpoint: string, _input: T) => invalid as R,
    });
    const port = createApiCanvasModelSqlQueryPort(apiClient, { record: vi.fn() });
    expect(await port.compile(input)).toEqual(invalid);
    expect(postJson.mock.calls[0]?.[0]).toContain(
      '/canvas%2Fone/transforms/model%2Fone/sql-compilation?tenantId=tenant-a'
    );
    expect(postJson.mock.calls[0]?.[0]).not.toContain('SELECT');
    expect(postJson.mock.calls[0]?.[1]).toEqual(input);
  });
  it('keeps the query methods callable when passed independently to a consumer', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const { apiClient } = createApiClientHarness({
      postJson: async <T, R>(_endpoint: string, _input: T) => invalid as R,
    });
    const { compile } = createApiCanvasModelSqlQueryPort(apiClient, { record: vi.fn() });
    expect(await compile(input)).toEqual(invalid);
  });
  it.each(['draftRevision', 'contextSha256', 'sqlSha256', 'transformNodeId'])(
    'rejects a response with another %s',
    async (key) => {
      setWorkspaceScope(buildWorkspaceScope());
      const response = { ...invalid, [key]: key.endsWith('Sha256') ? 'b'.repeat(64) : 'other' };
      const { apiClient } = createApiClientHarness({
        postJson: async <T, R>(_endpoint: string, _input: T) => response as R,
      });
      const record = vi.fn();
      await expect(
        createApiCanvasModelSqlQueryPort(apiClient, { record }).compile(input)
      ).rejects.toMatchObject({ reason: 'contract' });
      expect(record).toHaveBeenCalledWith({
        type: 'frontend.contract.failed',
        operation: 'CompileCanvasModelSql',
        reasonCode: 'response-contract-rejected',
      });
    }
  );
  it('preserves admitted SQL diagnostics without exposing arbitrary response fields', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const diagnostics = [
      {
        code: 'unknown_type',
        source: 'binding',
        message: 'No admitted type for pedidos.amount.',
        startOffset: 7,
        endOffset: 13,
      },
    ];
    const { apiClient } = createApiClientHarness({
      postJson: async () => {
        throw new ApiError({
          message: 'Internal connection secret',
          endpoint: '/data-sample',
          statusCode: 422,
          category: 'client',
          responseBody: {
            error: {
              type: 'unprocessable_entity',
              reason: 'invalid_model',
              details: { requestId: 'req-4032', diagnostics, password: 'secret' },
            },
          },
        });
      },
    });
    await expect(
      createApiCanvasModelSqlQueryPort(apiClient, { record: vi.fn() }).preview({
        ...input,
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        limit: 20,
      })
    ).rejects.toMatchObject({
      reason: 'unavailable',
      details: {
        code: 'invalid_model',
        requestId: 'req-4032',
        status: 422,
        diagnostics,
      },
    });
  });
  it('retains the validated PostgreSQL error code for request correlation', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const { apiClient } = createApiClientHarness({
      postJson: async () => {
        throw new ApiError({
          message: 'Database failed',
          endpoint: '/data-sample',
          statusCode: 422,
          category: 'client',
          responseBody: {
            error: {
              type: 'unprocessable_entity',
              reason: 'query_failed',
              details: {
                requestId: 'req-db',
                sqlState: '42703',
              },
            },
          },
        });
      },
    });
    await expect(
      createApiCanvasModelSqlQueryPort(apiClient, { record: vi.fn() }).preview({
        ...input,
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        limit: 20,
      })
    ).rejects.toMatchObject({
      details: { code: 'query_failed', sqlState: '42703', requestId: 'req-db' },
    });
  });
  it.each([422, 403])(
    'preserves the input identity only in an authorized %s response',
    async (statusCode) => {
      setWorkspaceScope(buildWorkspaceScope());
      const unavailable = { id: 'orders', name: 'Orders', cause: 'model_publication' };
      const { apiClient } = createApiClientHarness({
        getJson: async () => {
          throw new ApiError({
            message: 'Input unavailable',
            endpoint: '/sql-context',
            statusCode,
            category: 'client',
            responseBody: {
              error: {
                type: statusCode === 422 ? 'unprocessable_entity' : 'forbidden',
                reason: 'input_unavailable',
                details: { input: unavailable },
              },
            },
          });
        },
      });
      const failure = await createApiCanvasModelSqlQueryPort(apiClient, { record: vi.fn() })
        .context(target)
        .catch((error: unknown) => error);
      if (statusCode === 422) expect(failure).toMatchObject({ details: { input: unavailable } });
      else expect(failure).not.toHaveProperty('details.input');
    }
  );
  it('omits malformed diagnostics, request identity and driver secrets', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const { apiClient } = createApiClientHarness({
      postJson: async () => {
        throw new ApiError({
          message: 'postgres://secret',
          endpoint: '/data-sample',
          statusCode: 500,
          category: 'server',
          responseBody: {
            error: {
              type: 'internal_error',
              reason: 'query_failed',
              details: {
                requestId: 'postgres://secret',
                sqlState: 'password=secret',
                diagnostics: [{ code: 'internal', message: 'password=secret' }],
              },
            },
          },
        });
      },
    });
    const result = await createApiCanvasModelSqlQueryPort(apiClient, { record: vi.fn() })
      .preview({
        ...input,
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        limit: 20,
      })
      .catch((error: unknown) => error);
    expect(result).toMatchObject({
      reason: 'unavailable',
      details: {
        code: 'query_failed',
        status: 500,
        diagnostics: [],
      },
    });
    expect(JSON.stringify(result)).not.toContain('secret');
  });
  it('forwards cancellation rather than concealing it as success', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const { apiClient, getJson } = createApiClientHarness({
      getJson: async () => {
        throw new DOMException('aborted', 'AbortError');
      },
    });
    const controller = new AbortController();
    await expect(
      createApiCanvasModelSqlQueryPort(apiClient, { record: vi.fn() }).context(
        target,
        controller.signal
      )
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(getJson.mock.calls[0]?.[1]).toMatchObject({ signal: controller.signal });
  });
});
