// @vitest-environment jsdom

import { DbtProjectGraphProjectionSchema, type DbtProjectGraphProjection } from '@dvt/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../api/createApiClient';
import { createApiDbtProjectGraphQueryPort } from './dbtProjectGraph.api';
import type { DbtProjectFilesAuthorityBinding } from '../../ports/dbtProjectGraph';
import { createApiClientHarness, jsonResponse } from '../workspace/workspaceApiClient.test.harness';
import {
  buildWorkspaceScope,
  installWorkspaceScopeHarness,
  setWorkspaceScope,
} from '../workspace/workspaceScope.test.harness';

installWorkspaceScopeHarness();

function buildProjection(): DbtProjectGraphProjection {
  return DbtProjectGraphProjectionSchema.parse({
    schemaVersion: 'dbt-project-graph-projection.v1',
    authorityBinding: {
      schemaVersion: 'canvas-authoring-authority-binding.v1',
      canvasId: 'analytics-canvas',
      authority: { kind: 'dbt-project-files', projectRoot: '.' },
    },
    freshness: 'fresh',
    projectRevision: {
      projectRoot: '.',
      projectName: 'analytics',
      contentSetSha256: '1'.repeat(64),
      analyzedAt: '2026-07-13T10:00:00.000Z',
      analyzerVersion: 'dbt-cli-v1',
    },
    analysisSha256: '2'.repeat(64),
    nodes: [],
    edges: [],
    diagnostics: [],
    capabilities: { canPreview: false, canRun: false, codeOnlyResourceCount: 0 },
  });
}

function readFileAuthorityBinding(
  projection: DbtProjectGraphProjection
): DbtProjectFilesAuthorityBinding {
  if (projection.authorityBinding.authority.kind !== 'dbt-project-files') {
    throw new Error('Expected a dbt-project-files test fixture.');
  }
  return projection.authorityBinding as DbtProjectFilesAuthorityBinding;
}

describe('dbtProjectGraph api query port', () => {
  const request = {
    scope: { ...buildWorkspaceScope(), targetAdapter: 'temporal' as const },
    signal: new AbortController().signal,
  };
  beforeEach(() => {
    setWorkspaceScope(buildWorkspaceScope());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [500, 'server'],
    [204, 'response'],
    [200, 'response'],
  ] as const)(
    'preserves the protected graph failure on unreadable HTTP %s',
    async (status, category) => {
      const fetch = vi.fn(
        async () =>
          new Response(status === 204 ? null : '{invalid', {
            status,
            headers: { 'Content-Type': 'application/json' },
          })
      );
      vi.stubGlobal('fetch', fetch);
      const port = createApiDbtProjectGraphQueryPort(createApiClient('/api'));
      await expect(
        port.getProjectGraph(readFileAuthorityBinding(buildProjection()), request)
      ).rejects.toMatchObject({
        category,
        statusCode: status,
      });
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  );

  it('preserves a graph transport failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('private network route')));
    const port = createApiDbtProjectGraphQueryPort(createApiClient('/api'));
    await expect(
      port.getProjectGraph(readFileAuthorityBinding(buildProjection()), request)
    ).rejects.toMatchObject({
      category: 'network',
      statusCode: null,
    });
  });

  it('queries the protected file projection with granted scope and explicit authority', async () => {
    const projection = buildProjection();
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const { apiClient, requestRaw } = createApiClientHarness({
      requestRaw: async () => jsonResponse(projection),
    });
    const port = createApiDbtProjectGraphQueryPort(apiClient);

    await expect(
      port.getProjectGraph(readFileAuthorityBinding(projection), request)
    ).resolves.toEqual(projection);
    expect(requestRaw).toHaveBeenCalledWith(
      `/workspace/dbt/graph?tenantId=${scope.tenantId}&projectId=${scope.projectId}&environmentId=${scope.environmentId}&canvasId=analytics-canvas&projectRoot=.&projectionFeature=dbt-analysis-files.v1`,
      { method: 'GET', workspaceScope: request.scope, signal: request.signal }
    );
  });

  it('rejects malformed response data at the browser boundary', async () => {
    const { apiClient } = createApiClientHarness({
      requestRaw: async () => jsonResponse({ freshness: 'fresh' }),
    });
    const port = createApiDbtProjectGraphQueryPort(apiClient);

    await expect(
      port.getProjectGraph(readFileAuthorityBinding(buildProjection()), request)
    ).rejects.toThrowError();
  });

  it('rejects a valid projection bound to another Canvas authority', async () => {
    const requestedProjection = buildProjection();
    const mismatchedProjection = DbtProjectGraphProjectionSchema.parse({
      ...requestedProjection,
      authorityBinding: {
        ...requestedProjection.authorityBinding,
        canvasId: 'another-canvas',
      },
    });
    const { apiClient } = createApiClientHarness({
      requestRaw: async () => jsonResponse(mismatchedProjection),
    });
    const port = createApiDbtProjectGraphQueryPort(apiClient);

    await expect(
      port.getProjectGraph(readFileAuthorityBinding(requestedProjection), request)
    ).rejects.toThrow('returned a projection for a different authority');
  });

  it('does not issue a graph-draft request', async () => {
    const requestRaw = vi.fn(async () => jsonResponse(buildProjection()));
    const { apiClient } = createApiClientHarness({ requestRaw });
    const port = createApiDbtProjectGraphQueryPort(apiClient);

    await port.getProjectGraph(readFileAuthorityBinding(buildProjection()), request);

    expect(requestRaw.mock.calls.flat().join(' ')).not.toContain('/workspace/graph/draft');
  });
});
