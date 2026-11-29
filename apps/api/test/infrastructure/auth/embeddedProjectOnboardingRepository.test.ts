import { randomUUID } from 'node:crypto';
import process from 'node:process';

import { Pool, type PoolClient } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PrincipalGrantSnapshot } from '../../../src/application/ports/principalGrantRepository.js';
import { EmbeddedPrincipalGrantRepository } from '../../../src/infrastructure/auth/embeddedPrincipalGrantRepository.js';
import { EmbeddedProjectOnboardingRepository } from '../../../src/infrastructure/auth/embeddedProjectOnboardingRepository.js';

const GRANTS: PrincipalGrantSnapshot = {
  principal: { principalId: 'user-1', principalType: 'user' },
  suspended: false,
  tenantAccess: [
    {
      tenantId: 'tenant-a',
      allowedActions: ['project:create'],
      projectAccess: [],
    },
  ],
};

const CREATE_COMMAND = {
  principal: GRANTS.principal,
  tenantId: 'tenant-a',
  name: 'Analytics',
  idempotencyKey: 'request-1',
  defaultEnvironmentId: 'dev',
  creatorProjectActions: [
    'project:update',
    'workspace:graph-draft:view',
    'workspace:graph-draft:save',
  ],
  creatorWorkspaceActions: ['workspace:graph-draft:view', 'workspace:graph-draft:save'],
};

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
    const query = vi.fn(async (sql: string) =>
      sql.includes('WITH requested')
        ? { rows: [{ tenant_id: 'tenant-a', project_id: 'project-a', name: 'Analytics' }] }
        : { rows: [] }
    );
    const repository = new EmbeddedProjectOnboardingRepository(
      { query, connect: vi.fn() } as never,
      'dvt',
      {
        migrate: vi.fn(),
        save: vi.fn(),
        load: vi.fn(async () => ({
          ...GRANTS,
          tenantAccess: [
            {
              ...GRANTS.tenantAccess[0]!,
              projectAccess: [
                { projectId: 'project-a', allowedActions: [], environmentAccess: [] },
                { projectId: 'project-missing', allowedActions: [], environmentAccess: [] },
              ],
            },
          ],
        })),
      }
    );

    await expect(
      repository.listGrantedProjects({
        ...GRANTS.principal,
        subjectId: 'user-1',
        issuer: 'issuer',
        audience: 'audience',
        expiresAt: new Date('2030-01-01T00:00:00Z'),
        rawScopes: [],
        assertedTenantIds: [],
        assertedProjectIds: [],
      })
    ).resolves.toEqual({
      grantSnapshot: expect.objectContaining({ principal: GRANTS.principal }),
      tenantIds: ['tenant-a'],
      projects: [
        {
          tenantId: 'tenant-a',
          projectId: 'project-a',
          name: 'Analytics',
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
    expect(query).toHaveBeenCalledOnce();
  });
});

const integrationDatabaseUrl = process.env['DVT_PG_URL'] ?? process.env['DATABASE_URL'];
const describeWithPostgres = integrationDatabaseUrl ? describe : describe.skip;
const integrationSchema = `it_project_onboarding_${randomUUID().replaceAll('-', '')}`;
let integrationPool: Pool;
let integrationRepository: EmbeddedProjectOnboardingRepository;

describeWithPostgres('EmbeddedProjectOnboardingRepository concurrency', () => {
  beforeAll(async () => {
    integrationPool = new Pool({ connectionString: integrationDatabaseUrl });
    const principalGrants = new EmbeddedPrincipalGrantRepository(
      integrationPool,
      integrationSchema
    );
    integrationRepository = new EmbeddedProjectOnboardingRepository(
      integrationPool,
      integrationSchema,
      principalGrants
    );
    await principalGrants.migrate();
    await integrationRepository.migrate();
  });

  afterAll(async () => {
    await integrationPool.query(`DROP SCHEMA IF EXISTS "${integrationSchema}" CASCADE`);
    await integrationPool.end();
  });

  beforeEach(async () => {
    await integrationPool.query(
      `TRUNCATE TABLE "${integrationSchema}".project_creation_idempotency,
        "${integrationSchema}".projects,
        "${integrationSchema}".principal_grants CASCADE`
    );
    await integrationPool.query(
      `INSERT INTO "${integrationSchema}".principal_grants
        (principal_id, principal_type, suspended, tenant_access)
       VALUES ($1, $2, FALSE, $3::jsonb)`,
      [
        GRANTS.principal.principalId,
        GRANTS.principal.principalType,
        JSON.stringify(GRANTS.tenantAccess),
      ]
    );
  });

  it('replays concurrent equal commands and rejects a changed payload for the same key', async () => {
    const command = integrationCommand('Analytics', 'same-key');
    const outcomes = await Promise.all([
      integrationRepository.createProject(command, canCreateProject),
      integrationRepository.createProject(command, canCreateProject),
    ]);

    expect(outcomes.map((outcome) => outcome.kind).sort()).toEqual(['created', 'replayed']);
    await expect(
      integrationRepository.createProject(
        integrationCommand('Changed analytics', 'same-key'),
        canCreateProject
      )
    ).resolves.toEqual({ kind: 'idempotency_conflict' });
  });

  it('stores one description for the project and rejects concurrent stale revisions', async () => {
    const created = await integrationRepository.createProject(
      { ...CREATE_COMMAND, description: 'Initial description' },
      canCreateProject
    );
    if (created.kind !== 'created') throw new Error('Expected project creation');
    const command = {
      tenantId: created.project.tenantId,
      projectId: created.project.projectId,
      principal: GRANTS.principal,
      expectedRevision: 0,
    };
    const results = await Promise.all(
      ['First', 'Second'].map((description) =>
        integrationRepository.updateProjectDescription({ ...command, description }, () => true)
      )
    );
    expect(results.map((r) => r.kind).sort()).toEqual(['project_revision_conflict', 'updated']);
    await expect(
      integrationRepository.updateProjectDescription(
        { ...command, description: 'Revoked', expectedRevision: 1 },
        () => false
      )
    ).resolves.toEqual({ kind: 'forbidden' });
    await expect(
      integrationRepository.updateProjectDescription(
        { ...command, description: '', expectedRevision: 1 },
        () => true
      )
    ).resolves.toMatchObject({
      kind: 'updated',
      receipt: { description: '', metadataRevision: 2 },
    });
    await expect(
      integrationRepository.updateProjectDescription(
        { ...command, projectId: 'missing', description: '' },
        () => true
      )
    ).resolves.toEqual({ kind: 'project_not_found' });
  });

  it('maps a concurrent duplicate name to the typed outcome', async () => {
    const outcomes = await Promise.all([
      integrationRepository.createProject(
        integrationCommand('Shared name', 'name-a'),
        canCreateProject
      ),
      integrationRepository.createProject(
        integrationCommand('Shared name', 'name-b'),
        canCreateProject
      ),
    ]);

    expect(outcomes.map((outcome) => outcome.kind).sort()).toEqual([
      'created',
      'duplicate_project_name',
    ]);
  });

  it('preserves both grants when different projects are created concurrently', async () => {
    const outcomes = await Promise.all([
      integrationRepository.createProject(
        integrationCommand('Analytics', 'project-a'),
        canCreateProject
      ),
      integrationRepository.createProject(
        integrationCommand('Finance', 'project-b'),
        canCreateProject
      ),
    ]);

    expect(outcomes.map((outcome) => outcome.kind)).toEqual(['created', 'created']);
    const grants = await integrationPool.query<{
      tenant_access: PrincipalGrantSnapshot['tenantAccess'];
    }>(
      `SELECT tenant_access
         FROM "${integrationSchema}".principal_grants
        WHERE principal_id = $1 AND principal_type = $2`,
      [GRANTS.principal.principalId, GRANTS.principal.principalType]
    );
    const projectGrants = grants.rows[0]!.tenant_access[0]!.projectAccess;
    expect(projectGrants.map((grant) => grant.projectId).sort()).toEqual(
      outcomes
        .flatMap((outcome) =>
          outcome.kind === 'created' || outcome.kind === 'replayed'
            ? [outcome.project.projectId]
            : []
        )
        .sort()
    );
    const expectedActions = [...CREATE_COMMAND.creatorWorkspaceActions].sort();
    expect(projectGrants).toHaveLength(2);
    for (const grant of projectGrants) {
      expect(grant.allowedActions).toEqual([...CREATE_COMMAND.creatorProjectActions].sort());
      expect(grant.environmentAccess).toEqual([
        {
          environmentId: CREATE_COMMAND.defaultEnvironmentId,
          allowedActions: expectedActions,
        },
      ]);
    }
  });
});

function integrationCommand(name: string, idempotencyKey: string): typeof CREATE_COMMAND {
  return {
    ...CREATE_COMMAND,
    name,
    idempotencyKey,
  };
}

function canCreateProject(snapshot: PrincipalGrantSnapshot): boolean {
  return snapshot.tenantAccess.some((tenant) => tenant.allowedActions.includes('project:create'));
}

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
