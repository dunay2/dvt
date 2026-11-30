import Fastify, { type LightMyRequestResponse } from 'fastify';
import { describe, expect, it, vi, type Mock } from 'vitest';

import type { UpdateProjectDescriptionOutcome } from '../../../src/application/ports/projectOnboarding.js';
import { registerProjectDescriptionRoute } from '../../../src/entrypoints/http/projectDescriptionRoute.js';

const principal = {
  principalId: 'user',
  principalType: 'user' as const,
  subjectId: 'user',
  issuer: 'issuer',
  audience: 'dvt',
  expiresAt: new Date('2030-01-01'),
  rawScopes: [],
  assertedTenantIds: [],
  assertedProjectIds: [],
};
const receipt = {
  tenantId: 'team',
  projectId: 'sales',
  description: 'A description',
  metadataRevision: 1,
};
async function run(
  outcome: UpdateProjectDescriptionOutcome,
  options: { authenticated?: boolean; description?: string } = {}
): Promise<{
  response: LightMyRequestResponse;
  execute: Mock<() => Promise<UpdateProjectDescriptionOutcome>>;
}> {
  const app = Fastify();
  const execute = vi.fn(async () => outcome);
  registerProjectDescriptionRoute(app, {
    authenticator: {
      authenticateBearerToken: async () =>
        options.authenticated === false
          ? { ok: false, code: 'MISSING_TOKEN' }
          : { ok: true, principal },
    },
    updateProjectDescriptionUseCase: { execute },
    rateLimit: { max: 10, timeWindow: 1000 },
  });
  try {
    const response = await app.inject({
      method: 'PATCH',
      url: '/projects/team/sales/description',
      payload: { description: options.description ?? receipt.description, expectedRevision: 0 },
    });
    return { response, execute };
  } finally {
    await app.close();
  }
}

describe('project description route', () => {
  it('returns the stored description and revision', async () => {
    const { response, execute } = await run({ kind: 'updated', receipt });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(receipt);
    expect(execute).toHaveBeenCalledWith(principal, {
      tenantId: 'team',
      projectId: 'sales',
      description: receipt.description,
      expectedRevision: 0,
    });
  });
  it.each([
    ['forbidden', 403],
    ['project_not_found', 404],
    ['project_revision_conflict', 409],
  ] as const)('maps %s to its HTTP status', async (kind, status) => {
    const { response } = await run({ kind });
    expect(response.statusCode).toBe(status);
    expect(response.json().error.reason).toBe(kind);
  });
  it('rejects an absent bearer session before calling the service', async () => {
    const { response, execute } = await run({ kind: 'forbidden' }, { authenticated: false });
    expect(response.statusCode).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });
  it('rejects oversized descriptions before writing', async () => {
    const { response, execute } = await run(
      { kind: 'forbidden' },
      { description: 'x'.repeat(2001) }
    );
    expect(response.statusCode).toBe(400);
    expect(execute).not.toHaveBeenCalled();
  });
});
