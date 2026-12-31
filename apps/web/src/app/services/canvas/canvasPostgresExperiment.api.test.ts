// @vitest-environment jsdom
import { CanvasPostgresExperimentSubjectSchema } from '@dvt/contracts';
import { describe, it, expect } from 'vitest';

import { ApiError } from '../api/createApiClient';
import { createApiClientHarness } from '../workspace/workspaceApiClient.test.harness';
import {
  buildWorkspaceScope,
  installWorkspaceScopeHarness,
  setWorkspaceScope,
} from '../workspace/workspaceScope.test.harness';

import { createApiPostgresExperimentPort } from './canvasPostgresExperiment.api';

installWorkspaceScopeHarness();
const subject = CanvasPostgresExperimentSubjectSchema.parse({
  canvasId: 'c/a',
  transformNodeId: 'm/a',
  semanticPlanSha256: 'c'.repeat(64),
  draftRevision: '3',
  sqlSha256: 'a'.repeat(64),
  provenanceSha256: 'b'.repeat(64),
});
const empty = { experiments: [], volumes: [] };
describe('scoped PostgreSQL measurements', () => {
  it('only exchanges the bound model and numeric choices', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const client = createApiClientHarness({
      getJson: async <R>() => empty as R,
      postJson: async <_P, R>() => ({}) as R,
    });
    const port = createApiPostgresExperimentPort(client.apiClient);
    expect(await port.list(subject)).toEqual(empty);
    expect(client.postJson).not.toHaveBeenCalled();
    const prefix = '/workspace/graph/canvases/c%2Fa/transforms/m%2Fa/sql/experiments?';
    expect(client.getJson.mock.calls[0]![0]).toContain(prefix);
    const requestId = crypto.randomUUID();
    await expect(port.measure({ subject, limit: 10, requestId })).rejects.toThrow();
    const { canvasId, transformNodeId, ...body } = subject;
    expect(client.postJson.mock.calls[0]![1]).toEqual({ subject: body, limit: 10, requestId });
  });
  it('discards late results after a workspace change', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const client = createApiClientHarness({
      getJson: async <R>() => {
        setWorkspaceScope({ ...buildWorkspaceScope(), projectId: 'other' });
        return empty as R;
      },
    });
    await expect(createApiPostgresExperimentPort(client.apiClient).list(subject)).rejects.toThrow();
  });
  it('keeps transport failures out of presentation', async () => {
    setWorkspaceScope(buildWorkspaceScope());
    const client = createApiClientHarness({
      getJson: async () => {
        throw new ApiError({
          message: 'private context',
          endpoint: '',
          category: 'client',
          statusCode: 422,
          responseBody: { error: { reason: 'postgres_experiment_variant_unavailable' } },
        });
      },
    });
    await expect(
      createApiPostgresExperimentPort(client.apiClient).list(subject)
    ).rejects.toMatchObject({ reason: 'unsupported' });
  });
});
