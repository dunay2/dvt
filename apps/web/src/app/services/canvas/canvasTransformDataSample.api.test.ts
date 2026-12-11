// @vitest-environment jsdom

import { asIsoUtcString } from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';
import { TransformDataSampleRequestSchema } from '@dvt/contracts';

import { createApiClientHarness } from '../workspace/workspaceApiClient.test.harness';
import {
  buildWorkspaceScope,
  installWorkspaceScopeHarness,
  setWorkspaceScope,
} from '../workspace/workspaceScope.test.harness';

import { createApiCanvasTransformDataSampleQueryPort } from './canvasTransformDataSample.api';
import {
  CanvasTransformDataSampleFullJoinError,
  CanvasTransformDataSampleInvalidTextError,
  CanvasTransformDataSampleOutsideOutputPlanError,
  CanvasTransformDataSampleQueryError,
} from '../../ports/canvasDataSample';
import { ApiError } from '../api/createApiClient';

installWorkspaceScopeHarness();

describe('canvasTransformDataSample.api', () => {
  it.each([
    [
      422,
      CanvasTransformDataSampleOutsideOutputPlanError.reason,
      CanvasTransformDataSampleOutsideOutputPlanError,
    ],
    [422, CanvasTransformDataSampleFullJoinError.reason, CanvasTransformDataSampleFullJoinError],
    [
      422,
      'transform_data_sample_invalid_text_representation',
      CanvasTransformDataSampleInvalidTextError,
    ],
    [422, 'transform_data_sample_failed', CanvasTransformDataSampleQueryError],
    [403, CanvasTransformDataSampleFullJoinError.reason, CanvasTransformDataSampleQueryError],
  ])(
    'classifies only explicit preview diagnostics (%s, %s)',
    async (statusCode, reason, ErrorType) => {
      setWorkspaceScope(buildWorkspaceScope());
      const { apiClient } = createApiClientHarness({
        getJson: async () => {
          throw new ApiError({
            message: 'private provider diagnostic',
            endpoint: '/data-sample',
            statusCode,
            category: 'client',
            responseBody: { error: { type: 'unprocessable_entity', reason } },
          });
        },
      });
      const port = createApiCanvasTransformDataSampleQueryPort(apiClient, { record: vi.fn() });
      const failure = await port
        .previewTransformRows({ canvasId: 'canvas', transformNodeId: 'model', limit: 20 })
        .catch((error) => error);
      expect(failure.constructor).toBe(ErrorType);
      expect(failure.message).not.toContain('private provider diagnostic');
    }
  );
  it('includes the selected relation and semantic version without accepting client SQL', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const { apiClient, getJson } = createApiClientHarness({
      getJson: async <TResponse>() => ({}) as TResponse,
    });
    const port = createApiCanvasTransformDataSampleQueryPort(apiClient, { record: vi.fn() });
    const request = TransformDataSampleRequestSchema.parse({
      canvasId: 'canvas-orders',
      transformNodeId: 'transform-orders',
      relationId: 'join-1',
      semanticPlanSha256: 'a'.repeat(64),
      limit: 20,
    });
    await expect(port.previewTransformRows(request)).rejects.toBeInstanceOf(
      CanvasTransformDataSampleQueryError
    );
    expect(getJson).toHaveBeenCalledWith(
      expect.stringContaining(`&relationId=join-1&semanticPlanSha256=${'a'.repeat(64)}`)
    );
  });

  it('loads the card-owned Transform sample through its scoped query rail', async () => {
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const sample = {
      contractVersion: 1 as const,
      canvasId: 'canvas-orders',
      transformNodeId: 'transform-orders',
      draftRevision: 'revision-7',
      semanticPlanSha256: 'a'.repeat(64),
      columns: [{ name: 'order_id', type: 'integer', nullable: false }],
      rows: [{ values: ['1'] }],
      limit: 20,
      truncated: false,
      provenance: {
        mode: 'live' as const,
        sourceRefs: [
          {
            schemaVersion: 'connected-source-ref.v1' as const,
            connectionRef: {
              schemaVersion: 'connection-ref.v1' as const,
              connectionId: 'local-postgres-proof',
              provider: 'postgres',
            },
            sourceObjectId: 'relation/dvt/public/orders',
          },
        ],
        queriedAt: asIsoUtcString('2026-09-15T10:00:00.000Z'),
        limit: 20,
        navigation: 'bounded-first-page' as const,
      },
    };
    const { apiClient, getJson } = createApiClientHarness({
      getJson: async <TResponse>() => sample as TResponse,
    });
    const port = createApiCanvasTransformDataSampleQueryPort(apiClient, { record: vi.fn() });

    await expect(
      port.previewTransformRows({
        canvasId: sample.canvasId,
        transformNodeId: sample.transformNodeId,
        limit: 20,
      })
    ).resolves.toEqual(sample);
    expect(getJson).toHaveBeenCalledWith(
      `/workspace/graph/canvases/canvas-orders/transforms/transform-orders/data-sample?tenantId=${scope.tenantId}&projectId=${scope.projectId}&environmentId=${scope.environmentId}&limit=20`
    );
  });

  it('rejects a malformed response with one stable presentation error', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const record = vi.fn();
    const { apiClient } = createApiClientHarness({
      getJson: async <TResponse>() => ({ rows: [] }) as TResponse,
    });
    const port = createApiCanvasTransformDataSampleQueryPort(apiClient, { record });

    await expect(
      port.previewTransformRows({
        canvasId: 'canvas-orders',
        transformNodeId: 'transform-orders',
        limit: 20,
      })
    ).rejects.toBeInstanceOf(CanvasTransformDataSampleQueryError);
    expect(record).toHaveBeenCalledWith({
      type: 'frontend.contract.failed',
      operation: 'PreviewCanvasTransformRows',
      reasonCode: 'response-contract-rejected',
    });
  });
});
