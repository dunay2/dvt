/** Verify authentication, grant isolation and HTTP error translation around real route handlers. */
import Fastify from 'fastify';
import { expect, it, vi, type Mock } from 'vitest';

import { ProjectGitHubError } from '../../../src/application/ports/projectGitHub.js';
import { ProjectGitHubConfiguration } from '../../../src/application/services/ProjectGitHubConfiguration.js';
import { registerProjectGitHubRoutes } from '../../../src/entrypoints/http/projectGitHubRoutes.js';

const path = '/projects/company/data/github';
const principal = {
  principalId: 'reader',
  principalType: 'user' as const,
  subjectId: 'u',
  issuer: 'test',
  audience: 'test',
  expiresAt: new Date('2100-01-01'),
  rawScopes: [],
  assertedTenantIds: [],
  assertedProjectIds: [],
};
const command = { installationId: '71', repositoryId: '58', branch: 'main', expectedRevision: 0 };

type Harness = {
  app: ReturnType<typeof Fastify>;
  store: { read: Mock; save: Mock };
  provider: { list: Mock; verify: Mock };
};

function harness(canManage: boolean): Harness {
  const app = Fastify();
  const store = { read: vi.fn().mockResolvedValue(null), save: vi.fn() };
  const provider = { installations: () => ['71'], list: vi.fn(), verify: vi.fn() };
  const project = {
    tenantId: 'company',
    projectId: 'data',
    name: 'Data',
    environmentIds: ['dev'],
    canUpdateProject: canManage,
  };
  const projects = { execute: vi.fn().mockResolvedValue({ projects: [project] }) };
  const service = new ProjectGitHubConfiguration(store, provider, projects, {
    decideFromSnapshot: vi.fn(),
  });
  const authenticateBearerToken = vi.fn(async (token: string | undefined) =>
    token
      ? { ok: true as const, principal }
      : { ok: false as const, code: 'MISSING_TOKEN' as const }
  );
  registerProjectGitHubRoutes(app, {
    authenticator: { authenticateBearerToken },
    service,
    rateLimit: { max: 30, timeWindow: 60000 },
  });
  return { app, store, provider };
}

it('exposes only the current binding to project readers and rejects catalog and save requests', async () => {
  const { app, store, provider } = harness(false);
  const headers = { authorization: 'Bearer reader' };
  try {
    expect((await app.inject({ method: 'GET', url: path })).statusCode).toBe(401);
    const result = await app.inject({ method: 'GET', url: path, headers });
    expect(result.json()).toEqual({
      canManage: false,
      configured: true,
      installations: [],
      binding: null,
    });
    expect(
      (await app.inject({ method: 'GET', url: path + '/repositories?installationId=71', headers }))
        .statusCode
    ).toBe(403);
    expect(
      (await app.inject({ method: 'PUT', url: path, headers, payload: command })).statusCode
    ).toBe(403);
    expect(
      (await app.inject({ method: 'GET', url: '/projects/other/data/github', headers })).statusCode
    ).toBe(403);
    expect(provider.list).not.toHaveBeenCalled();
    expect(provider.verify).not.toHaveBeenCalled();
    expect(store.read).toHaveBeenCalledTimes(1);
  } finally {
    await app.close();
  }
});

it('validates a bind request and surfaces a CAS conflict only after provider verification', async () => {
  const { app, store, provider } = harness(true);
  const headers = { authorization: 'Bearer admin' };
  provider.verify.mockResolvedValue({ ...command, fullName: 'company/data' });
  store.save.mockRejectedValue(new ProjectGitHubError('revision_conflict'));
  try {
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: path,
          headers,
          payload: { ...command, repositoryId: '../other' },
        })
      ).statusCode
    ).toBe(400);
    expect(provider.verify).not.toHaveBeenCalled();
    expect(
      (await app.inject({ method: 'PUT', url: path, headers, payload: command })).statusCode
    ).toBe(409);
    expect(provider.verify).toHaveBeenCalledWith('company', command);
    expect(store.save).toHaveBeenCalledTimes(1);
  } finally {
    await app.close();
  }
});
