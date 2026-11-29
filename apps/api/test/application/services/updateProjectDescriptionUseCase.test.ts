import { describe, expect, it, vi, type Mock } from 'vitest';

import type { PrincipalGrantSnapshot } from '../../../src/application/ports/principalGrantRepository.js';
import type { IProjectOnboardingRepository } from '../../../src/application/ports/projectOnboarding.js';
import { UpdateProjectDescriptionUseCase } from '../../../src/application/services/updateProjectDescriptionUseCase.js';
import { EmbeddedAccessDecisionService } from '../../../src/infrastructure/auth/embeddedAccessDecisionService.js';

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
const command = {
  tenantId: 'team',
  projectId: 'sales',
  description: 'Quarterly revenue',
  expectedRevision: 0,
};

function snapshot(actions: readonly string[]): PrincipalGrantSnapshot {
  return {
    principal,
    suspended: false,
    tenantAccess: [
      {
        tenantId: 'team',
        allowedActions: [],
        projectAccess: [{ projectId: 'sales', allowedActions: actions, environmentAccess: [] }],
      },
    ],
  };
}

function fixture(
  actions: string[],
  lockedActions: string[]
): {
  updateProjectDescription: Mock<IProjectOnboardingRepository['updateProjectDescription']>;
  useCase: UpdateProjectDescriptionUseCase;
} {
  const decisions = new EmbeddedAccessDecisionService({
    load: async () => snapshot(actions),
    migrate: async () => {},
  });
  const updateProjectDescription = vi.fn<IProjectOnboardingRepository['updateProjectDescription']>(
    async (input, revalidate) =>
      revalidate(snapshot(lockedActions))
        ? {
            kind: 'updated',
            receipt: {
              tenantId: input.tenantId,
              projectId: input.projectId,
              description: input.description,
              metadataRevision: 1,
            },
          }
        : { kind: 'forbidden' }
  );
  return {
    updateProjectDescription,
    useCase: new UpdateProjectDescriptionUseCase({ updateProjectDescription }, decisions),
  };
}

describe('UpdateProjectDescription', () => {
  it('requires the update grant on the requested project', async () => {
    const { useCase, updateProjectDescription } = fixture(['project:create'], []);
    await expect(useCase.execute(principal, command)).resolves.toEqual({ kind: 'forbidden' });
    expect(updateProjectDescription).not.toHaveBeenCalled();
  });
  it('rejects a grant revoked before the write', async () => {
    const { useCase } = fixture(['project:update'], []);
    await expect(useCase.execute(principal, command)).resolves.toEqual({ kind: 'forbidden' });
  });
  it('prevents a grant for a different project from authorizing the write', async () => {
    const { useCase, updateProjectDescription } = fixture(['project:update'], ['project:update']);
    await expect(useCase.execute(principal, { ...command, projectId: 'other' })).resolves.toEqual({
      kind: 'forbidden',
    });
    expect(updateProjectDescription).not.toHaveBeenCalled();
  });
  it('returns the stored revision for an authorized write', async () => {
    const { useCase } = fixture(['project:update'], ['project:update']);
    await expect(useCase.execute(principal, command)).resolves.toMatchObject({
      kind: 'updated',
      receipt: { metadataRevision: 1, description: command.description },
    });
  });
});
