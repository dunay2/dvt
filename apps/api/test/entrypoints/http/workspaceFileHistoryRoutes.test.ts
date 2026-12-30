import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import { describe, expect, it, vi, type Mock } from 'vitest';

import type { IWorkspaceFileHistoryRepository } from '../../../src/application/ports/workspaceFileHistory.js';
import { ListWorkspaceFileHistoryUseCase } from '../../../src/application/services/listWorkspaceFileHistoryUseCase.js';
import { registerWorkspaceFileHistoryRoutes } from '../../../src/entrypoints/http/workspaceFileHistoryRoutes.js';

const SCOPE_QUERY = 'tenantId=tenant-a&projectId=project-a&environmentId=env-a';

function principal(): Record<string, unknown> {
  return {
    principalId: 'user-1',
    subjectId: 'user-1',
    issuer: 'issuer',
    audience: 'audience',
    principalType: 'user',
    expiresAt: new Date('2030-01-01T00:00:00Z'),
    rawScopes: [],
    assertedTenantIds: ['tenant-a'],
    assertedProjectIds: ['project-a'],
  };
}

describe('workspaceFileHistoryRoutes', () => {
  function buildApp(
    options: {
      readonly authenticated?: boolean;
      readonly authorized?: boolean;
      readonly repository?: IWorkspaceFileHistoryRepository;
      readonly commitFileVersion?: Mock;
    } = {}
  ): { readonly app: FastifyInstance; readonly authorize: Mock } {
    const app = Fastify({ logger: false });
    const repository =
      options.repository ??
      ({
        getDbtProjectGitStatus: vi.fn(),
        listFileHistory: vi.fn().mockResolvedValue([
          {
            commitSha: '0123456789abcdef',
            shortSha: '0123456',
            authorName: 'Ada',
            authoredAt: '2026-05-22T12:00:00.000Z',
            subject: 'Update staging orders model',
            path: 'models/staging/stg_orders.sql',
          },
        ]),
        getFileVersionContent: vi.fn().mockResolvedValue('select 1;'),
      } satisfies IWorkspaceFileHistoryRepository);
    const authorize = vi.fn().mockResolvedValue(
      options.authorized === false
        ? { ok: false, reason: 'ACTION_NOT_GRANTED' }
        : {
            ok: true,
            context: {
              principal: principal(),
              scope: { resource: 'environment', tenantId: { value: 'tenant-a' } },
              action: { kind: 'query', name: 'workspace:files:view' },
              requestId: 'req-1',
              authorizedAt: new Date('2026-05-22T00:00:00Z'),
            },
          }
    );

    registerWorkspaceFileHistoryRoutes(app, {
      authenticator: {
        authenticateBearerToken: vi.fn().mockResolvedValue(
          options.authenticated === false
            ? { ok: false, code: 'missing_token' }
            : {
                ok: true,
                principal: principal(),
              }
        ),
      } as never,
      authorizer: { authorize } as never,
      listUseCase: new ListWorkspaceFileHistoryUseCase(repository),
      versionQuery: repository,
      versionCommand: { commitFileVersion: options.commitFileVersion ?? vi.fn() },
      rateLimit: { max: 100, timeWindow: 60_000 },
    });

    return { app, authorize };
  }

  const gitStatus = '/workspace/dbt-project-git/status?' + SCOPE_QUERY;
  const config = 'sales/dbt_project.yml';
  const commitUrl = '/workspace/file-history/sales%2Fdbt_project.yml?' + SCOPE_QUERY;
  const expectedContentSha256 = 'f'.repeat(64);
  const review = { expectedHead: null };
  const versionScope = { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'env-a' };
  function projectHistory(): IWorkspaceFileHistoryRepository {
    return {
      getDbtProjectGitStatus: vi.fn().mockResolvedValue({
        branch: 'main',
        head: null,
        contentSha256: expectedContentSha256,
        files: 1,
        changes: [{ path: 'dbt_project.yml', kind: 'added' }],
      }),
      listFileHistory: vi.fn().mockResolvedValue([]),
      getFileVersionContent: vi.fn().mockResolvedValue('name: sales'),
    } satisfies IWorkspaceFileHistoryRepository;
  }

  it('preserves the reviewed dbt root across history and version content reads', async () => {
    const repository = projectHistory();
    const { app } = buildApp({ repository });
    const result = await app.inject(gitStatus + '&path=sales%2Fdbt_project.yml');
    expect(result.statusCode).toBe(200);
    expect(result.json()).toMatchObject({ head: null, branch: 'main' });
    expect(repository.getDbtProjectGitStatus).toHaveBeenCalledWith(versionScope, config);
    const sha = 'a'.repeat(40);
    const url = '/workspace/file-history/sales%2Fmodels%2Fx.sql';
    const query = '?' + SCOPE_QUERY + '&dbtProjectRoot=sales';
    expect((await app.inject(url + query)).statusCode).toBe(200);
    expect((await app.inject(url + '/' + sha + query)).statusCode).toBe(200);
    const scoped = { ...versionScope, dbtProjectRoot: 'sales' };
    expect(repository.listFileHistory).toHaveBeenCalledWith(
      scoped,
      'sales/models/x.sql',
      undefined
    );
    expect(repository.getFileVersionContent).toHaveBeenCalledWith(
      scoped,
      'sales/models/x.sql',
      sha
    );
    expect((await app.inject(gitStatus)).statusCode).toBe(400);
    expect((await app.inject(url + query + '&dbtProjectRoot=b')).statusCode).toBe(400);
    await app.close();
  });

  it('enforces read permission before queries and both save and view for reviewed project commits', async () => {
    const repository = projectHistory();
    const commitFileVersion = vi
      .fn()
      .mockResolvedValue({ kind: 'committed', commitSha: 'a'.repeat(40) });
    const { app, authorize } = buildApp({ repository, commitFileVersion });
    authorize.mockResolvedValueOnce({ ok: false, reason: 'ACTION_NOT_GRANTED' });
    expect((await app.inject(gitStatus + '&path=' + config)).statusCode).toBe(403);
    expect(repository.getDbtProjectGitStatus).not.toHaveBeenCalled();
    const payload = { expectedContentSha256, dbtProject: review, author: 'untrusted' };
    const request = { method: 'POST' as const, url: commitUrl, payload };
    authorize
      .mockResolvedValueOnce({ ok: true, context: { principal: principal() } })
      .mockResolvedValueOnce({ ok: false, reason: 'ACTION_NOT_GRANTED' });
    expect((await app.inject(request)).statusCode).toBe(403);
    expect(commitFileVersion).not.toHaveBeenCalled();
    expect((await app.inject(request)).statusCode).toBe(200);
    expect(authorize.mock.calls.slice(-2).map((call) => call[1].action.name)).toEqual([
      'workspace:files:save',
      'workspace:files:view',
    ]);
    expect(commitFileVersion).toHaveBeenCalledWith(versionScope, {
      ...payload,
      path: config,
      author: 'user-1',
    });
    await app.close();
  });
  it.each([
    null,
    {},
    'main',
    { expectedHead: 'refs/heads/main' },
    { expectedHead: '' },
    { expectedHead: null, another: true },
  ])('rejects invalid review %j before writing', async (dbtProject) => {
    const commitFileVersion = vi.fn();
    const { app } = buildApp({ commitFileVersion });
    const result = await app.inject({
      method: 'POST',
      url: commitUrl,
      payload: { expectedContentSha256, dbtProject },
    });
    expect(result.statusCode).toBe(400);
    expect(commitFileVersion).not.toHaveBeenCalled();
    await app.close();
  });

  it.each(['raven/project.json', 'raven/flows/' + 'a'.repeat(64) + '.flow.json'])(
    'fails closed for %s reads and commits without graph authority',
    async (path) => {
      const commitFileVersion = vi.fn();
      const { app } = buildApp({ commitFileVersion });
      const url = '/workspace/file-history/' + encodeURIComponent(path) + '?' + SCOPE_QUERY;
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404);
      const response = await app.inject({
        method: 'POST',
        url,
        payload: { expectedContentSha256: 'a'.repeat(64) },
      });
      expect(response.statusCode).toBe(404);
      expect(commitFileVersion).not.toHaveBeenCalled();
    }
  );

  it('returns scoped file history for a selected workspace file', async () => {
    const { app, authorize } = buildApp();

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/file-history/models%2Fstaging%2Fstg_orders.sql?${SCOPE_QUERY}`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        commitSha: '0123456789abcdef',
        shortSha: '0123456',
        authorName: 'Ada',
        authoredAt: '2026-05-22T12:00:00.000Z',
        subject: 'Update staging orders model',
        path: 'models/staging/stg_orders.sql',
      },
    ]);
    expect(authorize).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: { kind: 'query', name: 'workspace:files:view' } }),
      expect.any(String)
    );
  });

  it('fails closed when the bearer token is missing', async () => {
    const { app } = buildApp({ authenticated: false });

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/file-history/models%2Fstg_orders.sql?${SCOPE_QUERY}`,
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({
      error: {
        type: 'unauthorized',
        reason: 'missing_token',
      },
    });
  });

  it('fails closed when required scope is missing', async () => {
    const { app } = buildApp();

    const response = await app.inject({
      method: 'GET',
      url: '/workspace/file-history/models%2Fstg_orders.sql?tenantId=tenant-a&projectId=project-a',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: {
        type: 'bad_request',
        reason: 'missing_environment_id',
        target: 'environmentId',
      },
    });
  });

  it('rejects invalid file-history paths before querying history', async () => {
    const repository = {
      getDbtProjectGitStatus: vi.fn(),
      listFileHistory: vi.fn(),
      getFileVersionContent: vi.fn(),
    } satisfies IWorkspaceFileHistoryRepository;
    const { app } = buildApp({ repository });

    const response = await app.inject({
      method: 'GET',
      url: `/workspace/file-history/..%2Fpackage.json?${SCOPE_QUERY}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: {
        type: 'bad_request',
        reason: 'invalid_workspace_path',
        target: 'path',
      },
    });
    expect(repository.listFileHistory).not.toHaveBeenCalled();
  });

  it('requires the workspace write grant and commits the supplied message as the authenticated author', async () => {
    const commitFileVersion = vi
      .fn()
      .mockResolvedValue({ kind: 'committed', commitSha: 'a'.repeat(40) });
    const { app, authorize } = buildApp({ commitFileVersion });
    const expectedContentSha256 = 'b'.repeat(64);
    const response = await app.inject({
      method: 'POST',
      url: `/workspace/file-history/operations%2Ftarea.task.sql?${SCOPE_QUERY}`,
      payload: { expectedContentSha256, author: 'spoofed', message: '  Ajustar ventas  ' },
    });
    expect(response.statusCode).toBe(200);
    expect(authorize).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: { kind: 'command', name: 'workspace:files:save' } }),
      expect.any(String)
    );
    expect(commitFileVersion).toHaveBeenCalledWith(
      { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'env-a' },
      {
        path: 'operations/tarea.task.sql',
        expectedContentSha256,
        author: 'user-1',
        message: 'Ajustar ventas',
      }
    );
    await app.close();
  });

  it.each([23, 'dos\nlíneas', 'x'.repeat(201)])(
    'rejects an invalid commit message before dispatch',
    async (message) => {
      const commitFileVersion = vi.fn();
      const { app } = buildApp({ commitFileVersion });
      const response = await app.inject({
        method: 'POST',
        url: `/workspace/file-history/operations%2Ftarea.task.sql?${SCOPE_QUERY}`,
        payload: { expectedContentSha256: 'b'.repeat(64), message },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ error: { target: 'message' } });
      expect(commitFileVersion).not.toHaveBeenCalled();
      await app.close();
    }
  );
});
