import { writeFile } from 'node:fs/promises';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  ROUTE_SCOPE,
  SCOPE_QUERY,
  useWorkspaceFilesFixture,
} from './workspaceFilesRoutes.fixture.js';

describe('workspaceFilesRoutes', () => {
  const { buildApp, getScopeRoot } = useWorkspaceFilesFixture();

  it('lists direct files only for an admitted directory and authorized workspace', async () => {
    const { app } = buildApp();
    const endpoint = '/workspace/files?' + SCOPE_QUERY;
    const listing = await app.inject(endpoint + '&directory=models/staging');
    expect(listing.statusCode).toBe(200);
    expect(listing.json()).toEqual({
      entries: ['models/staging/stg_orders.sql'],
      nextCursor: null,
    });
    for (const invalid of ['cursor=x', 'directory=..', 'directory=a&directory=b']) {
      expect((await app.inject(endpoint + '&' + invalid)).statusCode).toBe(400);
    }
    expect(
      (await buildApp({ authorized: false }).app.inject(endpoint + '&directory=models')).statusCode
    ).toBe(403);
  });

  it('returns scoped workspace file tree', async () => {
    const { app, authorize } = buildApp();

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files?${SCOPE_QUERY}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'file', path: 'README.md' }),
        expect.objectContaining({
          kind: 'directory',
          path: 'models',
          children: expect.any(Array),
        }),
      ])
    );
    expect(authorize).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: { kind: 'query', name: 'workspace:files:view' } }),
      expect.any(String)
    );
  });

  it('does not expose files from another authorized workspace scope', async () => {
    const { app } = buildApp();

    const response = await app.inject({
      method: 'GET',
      url: '/workspace/files?tenantId=tenant-a&projectId=project-a&environmentId=env-b',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
  });

  it('returns scoped workspace file content', async () => {
    const { app, resolveFileContext } = buildApp();

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files/models%2Fstaging%2Fstg_orders.sql?${SCOPE_QUERY}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      path: 'models/staging/stg_orders.sql',
      name: 'stg_orders.sql',
      language: 'sql',
      content: 'select * from orders',
      contentSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      lastModified: expect.any(String),
      authoringAuthority: {
        kind: 'resolved',
        binding: {
          schemaVersion: 'canvas-authoring-authority-binding.v1',
          canvasId: 'orders-canvas',
          authority: { kind: 'dbt-project-files', projectRoot: '.' },
        },
      },
    });
    expect(resolveFileContext).toHaveBeenCalledWith(ROUTE_SCOPE, 'models/staging/stg_orders.sql');
  });

  it.each([
    { authenticated: false, expected: 401 },
    { authorized: false, expected: 403 },
  ])(
    'does not discover file authority before authentication/authorization: %s',
    async (options) => {
      const { app, resolveFileContext } = buildApp(options);
      const response = await app.inject({
        method: 'GET',
        url: `/workspace/files/models%2Fstaging%2Fstg_orders.sql?${SCOPE_QUERY}`,
      });
      expect(response.statusCode).toBe(options.expected);
      expect(resolveFileContext).not.toHaveBeenCalled();
    }
  );

  it('returns last-modified freshness metadata with workspace file content', async () => {
    const { app } = buildApp();

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files/models%2Fstaging%2Fstg_orders.sql?${SCOPE_QUERY}`,
    });

    expect(response.statusCode).toBe(200);
    expect(Date.parse(response.json().lastModified)).not.toBeNaN();
  });

  it('persists scoped workspace file content through the save command', async () => {
    const { app, authorize } = buildApp();

    const response = await app.inject({
      method: 'POST',
      url: `/workspace/files/models%2Fgenerated%2Forders_daily.sql?${SCOPE_QUERY}`,
      payload: {
        content: 'select * from raw.orders',
        expectedRevision: { kind: 'absent' },
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      kind: 'saved',
      disposition: 'created',
      path: 'models/generated/orders_daily.sql',
      contentSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      lastModified: expect.any(String),
    });
    expect(authorize).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: { kind: 'command', name: 'workspace:files:save' } }),
      expect.any(String)
    );

    const readResponse = await app.inject({
      method: 'GET',
      url: `/workspace/files/models%2Fgenerated%2Forders_daily.sql?${SCOPE_QUERY}`,
    });
    expect(readResponse.statusCode).toBe(200);
    expect(readResponse.json().content).toBe('select * from raw.orders');
  });

  it('rejects a stale workspace file revision without overwriting newer content', async () => {
    const { app } = buildApp();
    const path = 'models%2Fstaging%2Fstg_orders.sql';
    const initial = await app.inject({
      method: 'GET',
      url: `/workspace/files/${path}?${SCOPE_QUERY}`,
    });
    const expectedRevision = {
      kind: 'content_sha256',
      value: initial.json().contentSha256,
    };

    const first = await app.inject({
      method: 'POST',
      url: `/workspace/files/${path}?${SCOPE_QUERY}`,
      payload: { content: 'select order_id from orders', expectedRevision },
    });
    const stale = await app.inject({
      method: 'POST',
      url: `/workspace/files/${path}?${SCOPE_QUERY}`,
      payload: { content: 'select customer_id from orders', expectedRevision },
    });

    expect(first.statusCode).toBe(200);
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toEqual({
      error: { type: 'conflict', reason: 'workspace_file_revision_conflict' },
    });
    const current = await app.inject({
      method: 'GET',
      url: `/workspace/files/${path}?${SCOPE_QUERY}`,
    });
    expect(current.json().content).toBe('select order_id from orders');
  });

  it('requires an explicit expected revision for every save command', async () => {
    const { app } = buildApp();

    const response = await app.inject({
      method: 'POST',
      url: `/workspace/files/models%2Fgenerated%2Forders_daily.sql?${SCOPE_QUERY}`,
      payload: { content: 'select * from raw.orders' },
    });

    expectFileFailure(response, 400, {
      type: 'bad_request',
      reason: 'invalid_workspace_file_revision',
      target: 'expectedRevision',
    });
  });

  it('rejects invalid save bodies before writing content', async () => {
    const { app } = buildApp();

    const response = await app.inject({
      method: 'POST',
      url: `/workspace/files/models%2Fgenerated%2Forders_daily.sql?${SCOPE_QUERY}`,
      payload: { content: null },
    });

    expectFileFailure(response, 400, {
      type: 'bad_request',
      reason: 'invalid_workspace_path',
      target: 'content',
    });
  });

  it('returns canonical not-found envelope for a missing workspace file', async () => {
    const { app } = buildApp();

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files/models%2Fmissing.sql?${SCOPE_QUERY}`,
    });

    expectFileFailure(response, 404, { type: 'not_found', reason: 'workspace_file_not_found' });
  });

  it('rejects path traversal before reading from the repository', async () => {
    const { app } = buildApp();

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files/..%2Fpackage.json?${SCOPE_QUERY}`,
    });

    expectFileFailure(response, 400, {
      type: 'bad_request',
      reason: 'invalid_workspace_path',
      target: 'path',
    });
  });

  it('rejects unsupported workspace file types before reading content', async () => {
    const { app } = buildApp();
    await writeFile(path.join(getScopeRoot(), 'image.png'), 'not a text source file', 'utf8');

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files/image.png?${SCOPE_QUERY}`,
    });

    expectFileFailure(response, 400, {
      type: 'bad_request',
      reason: 'invalid_workspace_path',
      target: 'path',
    });
  });

  it('rejects oversized workspace files before returning content', async () => {
    const { app } = buildApp({ maxFileBytes: 10 });

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files/models%2Fstaging%2Fstg_orders.sql?${SCOPE_QUERY}`,
    });

    expectFileFailure(response, 400, {
      type: 'bad_request',
      reason: 'invalid_workspace_path',
      target: 'path',
    });
  });

  it('fails closed when the workspace file action is denied', async () => {
    const { app } = buildApp({ authorized: false });

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files?${SCOPE_QUERY}`,
    });

    expectFileFailure(response, 403, { type: 'forbidden', reason: 'action_not_granted' });
  });

  it('fails closed when the bearer token is missing', async () => {
    const { app } = buildApp({ authenticated: false });

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files?${SCOPE_QUERY}`,
    });

    expectFileFailure(response, 401, { type: 'unauthorized', reason: 'missing_token' });
  });

  it.each([
    ['', 'missing_tenant_id', 'tenantId'],
    ['tenantId=', 'invalid_tenant_id', 'tenantId'],
    ['tenantId=tenant-a', 'missing_project_id', 'projectId'],
    ['tenantId=tenant-a&projectId=', 'invalid_project_id', 'projectId'],
    ['tenantId=tenant-a&projectId=project-a', 'missing_environment_id', 'environmentId'],
    [
      'tenantId=tenant-a&projectId=project-a&environmentId=',
      'invalid_environment_id',
      'environmentId',
    ],
    ['tenantId=&projectId=&environmentId=', 'invalid_tenant_id', 'tenantId'],
  ])('rejects invalid required scope before authorization: %s', async (query, reason, target) => {
    const { app, authorize } = buildApp();

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/files?${query}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: {
        type: 'bad_request',
        reason,
        target,
      },
    });
    expect(authorize).not.toHaveBeenCalled();
  });
});
function expectFileFailure(
  response: Readonly<{ statusCode: number; json(): unknown }>,
  status: number,
  error: Readonly<{ type: string; reason: string; target?: string }>
): void {
  expect(response.statusCode).toBe(status);
  expect(response.json()).toStrictEqual({ error });
}
