import type { PoolClient } from 'pg';
import { describe, expect, it, vi } from 'vitest';

import type { PrincipalGrantSnapshot } from '../../../src/application/ports/principalGrantRepository.js';
import type { AuthenticatedPrincipal } from '../../../src/domain/auth/types.js';
import { EmbeddedProjectOnboardingRepository } from '../../../src/infrastructure/auth/embeddedProjectOnboardingRepository.js';

import { CREATE_COMMAND, GRANTS } from './projectOnboarding.test-support.js';

const CATALOG_PRINCIPAL: AuthenticatedPrincipal = {
  ...GRANTS.principal,
  subjectId: 'user-1',
  issuer: 'issuer',
  audience: 'audience',
  expiresAt: new Date('2030-01-01T00:00:00Z'),
  rawScopes: [],
  assertedTenantIds: [],
  assertedProjectIds: [],
};

function grantsForProjects(...projectIds: string[]): PrincipalGrantSnapshot {
  return {
    ...GRANTS,
    tenantAccess: [
      {
        ...GRANTS.tenantAccess[0]!,
        projectAccess: projectIds.map((projectId) => ({
          projectId,
          allowedActions: [],
          environmentAccess: [],
        })),
      },
    ],
  };
}

describe('EmbeddedProjectOnboardingRepository', () => {
  it('serializes grant mutation and persists the exact authorized profile', async () => {
    const events: string[] = [];
    const save = vi.fn(async () => {
      events.push('save-grants');
    });
    const transactionGrants = {
      migrate: vi.fn(),
      load: vi.fn(async (_principal, options) => {
        expect(options).toEqual({ forUpdate: true });
        events.push('load-grants-for-update');
        return GRANTS;
      }),
      save,
    };
    const client = createClient(events);
    const repository = new EmbeddedProjectOnboardingRepository(
      { connect: vi.fn(async () => client), query: vi.fn() } as never,
      'dvt',
      transactionGrants,
      () => transactionGrants
    );

    const outcome = await repository.createProject(CREATE_COMMAND, () => true);

    expect(outcome).toEqual({
      kind: 'created',
      project: expect.objectContaining({
        tenantId: 'tenant-a',
        name: 'Analytics',
        environmentIds: ['dev'],
      }),
      defaultWorkspace: expect.objectContaining({
        tenantId: 'tenant-a',
        projectName: 'Analytics',
        environmentId: 'dev',
      }),
    });
    expect(events.indexOf('advisory-lock')).toBeLessThan(events.indexOf('load-idempotency'));
    expect(events.indexOf('load-grants-for-update')).toBeLessThan(events.indexOf('insert-project'));
    expect(events.indexOf('insert-project')).toBeLessThan(events.indexOf('insert-environment'));
    expect(events.indexOf('insert-environment')).toBeLessThan(events.indexOf('save-grants'));
    expect(events.indexOf('save-grants')).toBeLessThan(events.indexOf('save-idempotency'));
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantAccess: [
          expect.objectContaining({
            projectAccess: [
              expect.objectContaining({
                allowedActions: CREATE_COMMAND.creatorProjectActions,
                environmentAccess: [
                  expect.objectContaining({
                    allowedActions: CREATE_COMMAND.creatorWorkspaceActions,
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  });

  it('rejects creation when the canonical action is revoked under the transaction lock', async () => {
    const events: string[] = [];
    const revokedGrants: PrincipalGrantSnapshot = {
      ...GRANTS,
      tenantAccess: [
        {
          ...GRANTS.tenantAccess[0]!,
          allowedActions: [],
        },
      ],
    };
    const transactionGrants = {
      migrate: vi.fn(),
      load: vi.fn(async () => {
        events.push('load-grants-for-update');
        return revokedGrants;
      }),
      save: vi.fn(),
    };
    const client = createClient(events);
    const repository = new EmbeddedProjectOnboardingRepository(
      { connect: vi.fn(async () => client), query: vi.fn() } as never,
      'dvt',
      transactionGrants,
      () => transactionGrants
    );
    const revalidateLockedGrants = vi.fn(() => {
      events.push('revalidate-locked-grants');
      return false;
    });

    await expect(repository.createProject(CREATE_COMMAND, revalidateLockedGrants)).resolves.toEqual(
      { kind: 'action_not_granted' }
    );

    expect(revalidateLockedGrants).toHaveBeenCalledWith(revokedGrants);
    expect(events.indexOf('load-grants-for-update')).toBeLessThan(
      events.indexOf('revalidate-locked-grants')
    );
    expect(events).not.toContain('insert-project');
    expect(transactionGrants.save).not.toHaveBeenCalled();
  });

  it('reports missing project records instead of fabricating names from ids', async () => {
    const query = vi.fn().mockResolvedValue({
      rows: [
        {
          tenant_id: 'tenant-a',
          project_id: 'project-a',
          name: 'Analytics',
          description: 'Monthly sales',
          metadata_revision: 2,
        },
      ],
    });
    const grants = grantsForProjects('project-a', 'project-missing');
    const repository = new EmbeddedProjectOnboardingRepository(
      { query, connect: vi.fn() } as never,
      'dvt',
      { migrate: vi.fn(), save: vi.fn(), load: vi.fn().mockResolvedValue(grants) }
    );

    await expect(repository.listGrantedProjects(CATALOG_PRINCIPAL)).resolves.toEqual({
      grantSnapshot: expect.objectContaining({ principal: GRANTS.principal }),
      tenantIds: ['tenant-a'],
      projects: [
        {
          tenantId: 'tenant-a',
          projectId: 'project-a',
          name: 'Analytics',
          description: 'Monthly sales',
          metadataRevision: 2,
          environmentIds: [],
        },
      ],
      integrityFindings: [
        {
          kind: 'missing_project_record',
          tenantId: 'tenant-a',
          projectId: 'project-missing',
        },
      ],
    });
    expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('WITH requested'), [
      ['tenant-a', 'tenant-a'],
      ['project-a', 'project-missing'],
    ]);
  });
});

function createClient(events: string[]): PoolClient {
  return {
    release: vi.fn(),
    query: vi.fn(async (sql: string) => {
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) {
        events.push(sql.toLowerCase());
        return { rows: [] };
      }
      const statements = [
        ['pg_advisory_xact_lock', 'advisory-lock'],
        ['FROM "dvt".project_creation_idempotency', 'load-idempotency'],
        ['INSERT INTO "dvt".projects', 'insert-project'],
        ['INSERT INTO "dvt".project_environments', 'insert-environment'],
        ['INSERT INTO "dvt".project_creation_idempotency', 'save-idempotency'],
      ] as const;
      const matched = statements.find(([pattern]) => sql.includes(pattern));
      if (matched) {
        const event = matched[1];
        events.push(event);
        return { rows: event === 'insert-project' ? [{ project_id: 'analytics-12345678' }] : [] };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    }),
  } as never;
}
