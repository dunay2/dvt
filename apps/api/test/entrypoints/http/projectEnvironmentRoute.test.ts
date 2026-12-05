import Fastify, { type LightMyRequestResponse } from 'fastify';
import { describe, expect, it, vi, type Mock } from 'vitest';

import type { CreateProjectEnvironmentOutcome } from '../../../src/application/ports/projectOnboarding.js';
import { registerProjectEnvironmentRoute } from '../../../src/entrypoints/http/projectEnvironmentRoute.js';

const principal = {
  principalId: 'owner',
  principalType: 'user' as const,
  subjectId: 'owner',
  issuer: 'issuer',
  audience: 'dvt',
  expiresAt: new Date('2030-01-01'),
  rawScopes: [],
  assertedTenantIds: [],
  assertedProjectIds: [],
};
const workspace = {
  tenantId: 'team',
  projectId: 'sales',
  projectName: 'Sales',
  environmentId: 'qa',
};

async function postEnvironment(
  outcome: CreateProjectEnvironmentOutcome,
  payload: Record<string, string> = { environmentId: 'qa' },
  authenticated = true
): Promise<{
  response: LightMyRequestResponse;
  execute: Mock<() => Promise<CreateProjectEnvironmentOutcome>>;
}> {
  const app = Fastify();
  const execute = vi.fn(async () => outcome);
  registerProjectEnvironmentRoute(app, {
    authenticator: {
      authenticateBearerToken: async () =>
        authenticated ? { ok: true, principal } : { ok: false, code: 'MISSING_TOKEN' },
    },
    useCase: { execute },
    rateLimit: { max: 10, timeWindow: 1000 },
  });
  try {
    const response = await app.inject({
      method: 'POST',
      url: '/projects/team/sales/environments',
      headers: { 'x-project-id': 'wrong-project', 'x-tenant-id': 'wrong-tenant' },
      payload,
    });
    return { response, execute };
  } finally {
    await app.close();
  }
}

describe('project environment route', () => {
  it.each([
    ['created', 201],
    ['replayed', 200],
  ] as const)('returns the %s receipt for the explicit project', async (kind, status) => {
    const { response, execute } = await postEnvironment({ kind, workspace });
    expect(response.statusCode).toBe(status);
    expect(response.json()).toEqual(workspace);
    expect(execute).toHaveBeenCalledExactlyOnceWith(principal, {
      tenantId: 'team',
      projectId: 'sales',
      environmentId: 'qa',
    });
  });

  it.each([
    ['forbidden', 403],
    ['project_not_found', 404],
    ['environment_exists', 409],
  ] as const)('maps %s to %d', async (kind, status) => {
    const { response } = await postEnvironment({ kind });
    expect(response.statusCode).toBe(status);
    expect(response.json()).toMatchObject({ error: { reason: kind } });
  });

  it.each([[{ environmentId: '../prod' }], [{ environmentId: 'qa', tenantId: 'wrong-tenant' }]])(
    'rejects invalid command payload %j before dispatch',
    async (payload) => {
      const { response, execute } = await postEnvironment({ kind: 'forbidden' }, payload);
      expect(response.statusCode).toBe(400);
      expect(execute).not.toHaveBeenCalled();
    }
  );

  it('requires an authenticated bearer session', async () => {
    const { response, execute } = await postEnvironment({ kind: 'forbidden' }, undefined, false);
    expect(response.statusCode).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });
});
