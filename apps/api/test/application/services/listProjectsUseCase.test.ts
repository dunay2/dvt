import { describe, expect, it, vi } from 'vitest';

import { AUTHORIZATION_ACTION } from '../../../src/application/ports/accessDecision.js';
import { ListProjectsUseCase } from '../../../src/application/services/listProjectsUseCase.js';

const PRINCIPAL = {
  principalId: 'user-1',
  principalType: 'user' as const,
  subjectId: 'user-1',
  issuer: 'issuer',
  audience: 'audience',
  expiresAt: new Date('2030-01-01T00:00:00Z'),
  rawScopes: [],
  assertedTenantIds: ['tenant-a', 'tenant-b', 'tenant-c'],
  assertedProjectIds: [],
};

describe('ListProjectsUseCase', () => {
  it('projects edit capability for the selected project without changing the legacy catalog', async () => {
    const project = {
      tenantId: 'tenant-a',
      projectId: 'sales',
      name: 'Sales',
      environmentIds: ['dev'],
    };
    const repository = {
      listGrantedProjects: vi.fn(async () => ({
        grantSnapshot: null,
        tenantIds: [],
        projects: [{ ...project, description: 'Revenue reporting', metadataRevision: 3 }],
        integrityFindings: [],
      })),
    };
    const decideManyFromSnapshot = vi.fn(
      () => [{ ok: false, reason: 'ACTION_NOT_GRANTED' }] as const
    );
    const service = new ListProjectsUseCase(repository as never, { decideManyFromSnapshot });
    expect((await service.execute(PRINCIPAL)).projects).toEqual([project]);
    expect((await service.execute(PRINCIPAL, true)).projects).toEqual([
      {
        ...project,
        description: 'Revenue reporting',
        metadataRevision: 3,
        canUpdateProject: false,
      },
    ]);
    expect(decideManyFromSnapshot).toHaveBeenLastCalledWith(PRINCIPAL, null, [
      expect.objectContaining({ resource: 'project', action: AUTHORIZATION_ACTION.projectUpdate }),
    ]);
  });

  it('derives catalog visibility and create capability from the same grant snapshot', async () => {
    const grantSnapshot = {
      principal: PRINCIPAL,
      suspended: false,
      tenantAccess: [],
    };
    const repository = {
      listGrantedProjects: vi.fn(async () => ({
        grantSnapshot,
        tenantIds: ['tenant-a', 'tenant-b', 'tenant-c'],
        projects: [],
        integrityFindings: [],
      })),
    };
    const decide = vi.fn(() => {
      throw new Error('ListProjects must not authorize tenants one by one.');
    });
    const decideMany = vi.fn(() => {
      throw new Error('ListProjects must not load a second grant snapshot.');
    });
    const decideManyFromSnapshot = vi.fn((_principal, _snapshot, requestedScopes) =>
      requestedScopes.map((requestedScope: { readonly tenantId: { readonly value: string } }) =>
        requestedScope.tenantId.value === 'tenant-b'
          ? ({ ok: false, reason: 'ACTION_NOT_GRANTED' } as const)
          : ({
              ok: true,
              approvedScope: {
                resource: 'tenant',
                tenantId: requestedScope.tenantId,
              },
            } as const)
      )
    );
    const useCase = new ListProjectsUseCase(
      repository as never,
      {
        decide,
        decideMany,
        decideManyFromSnapshot,
      } as never
    );

    await expect(useCase.execute(PRINCIPAL)).resolves.toEqual({
      tenants: [
        { tenantId: 'tenant-a', canCreateProject: true },
        { tenantId: 'tenant-b', canCreateProject: false },
        { tenantId: 'tenant-c', canCreateProject: true },
      ],
      projects: [],
      integrityFindings: [],
    });
    expect(repository.listGrantedProjects).toHaveBeenCalledOnce();
    expect(decide).not.toHaveBeenCalled();
    expect(decideMany).not.toHaveBeenCalled();
    expect(decideManyFromSnapshot).toHaveBeenCalledOnce();
    expect(decideManyFromSnapshot).toHaveBeenCalledWith(
      PRINCIPAL,
      grantSnapshot,
      expect.arrayContaining([
        expect.objectContaining({
          resource: 'tenant',
          action: AUTHORIZATION_ACTION.projectCreate,
        }),
      ])
    );
  });
});
