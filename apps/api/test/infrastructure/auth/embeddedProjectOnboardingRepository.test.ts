import { randomUUID } from 'node:crypto';
import process from 'node:process';

import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { PrincipalGrantSnapshot } from '../../../src/application/ports/principalGrantRepository.js';
import { EmbeddedPrincipalGrantRepository } from '../../../src/infrastructure/auth/embeddedPrincipalGrantRepository.js';
import { EmbeddedProjectOnboardingRepository } from '../../../src/infrastructure/auth/embeddedProjectOnboardingRepository.js';

import { CREATE_COMMAND, GRANTS } from './projectOnboarding.test-support.js';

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

  it('creates an environment and its scoped grant atomically with idempotent retries', async () => {
    const created = await integrationRepository.createProject(CREATE_COMMAND, canCreateProject);
    if (created.kind !== 'created') throw new Error('Expected project creation');
    const command = {
      tenantId: created.project.tenantId,
      projectId: created.project.projectId,
      environmentId: 'staging',
      principal: GRANTS.principal,
    };
    await expect(integrationRepository.createEnvironment(command, () => false)).resolves.toEqual({
      kind: 'forbidden',
    });
    const results = await Promise.all([
      integrationRepository.createEnvironment(command, () => true),
      integrationRepository.createEnvironment(command, () => true),
    ]);
    expect(results.map((result) => result.kind).sort()).toEqual(['created', 'replayed']);
    const table = await integrationPool.query<{ environment_id: string }>(
      `SELECT environment_id FROM "${integrationSchema}".project_environments
        WHERE tenant_id = $1 AND project_id = $2 ORDER BY environment_id`,
      [command.tenantId, command.projectId]
    );
    expect(table.rows).toEqual([{ environment_id: 'dev' }, { environment_id: 'staging' }]);
  });

  it('backfills environments from existing grants and retains a custom initial environment', async () => {
    const command = { ...CREATE_COMMAND, defaultEnvironmentId: 'qa' };
    const created = await integrationRepository.createProject(command, canCreateProject);
    if (created.kind !== 'created') throw new Error('Expected project creation');
    expect(created.defaultWorkspace.environmentId).toBe('qa');
    await expect(
      integrationRepository.createProject(CREATE_COMMAND, canCreateProject)
    ).resolves.toEqual({ kind: 'idempotency_conflict' });
    await integrationPool.query(`DELETE FROM "${integrationSchema}".project_environments`);
    await integrationRepository.migrate();
    await integrationRepository.migrate();
    const result = await integrationPool.query<{ environment_id: string }>(
      `SELECT environment_id FROM "${integrationSchema}".project_environments`
    );
    expect(result.rows).toEqual([{ environment_id: 'qa' }]);
  });

  it('keeps environment identity unique across project operators', async () => {
    const created = await integrationRepository.createProject(CREATE_COMMAND, canCreateProject);
    if (created.kind !== 'created') throw new Error('Expected project creation');
    const { tenantId, projectId } = created.defaultWorkspace;
    const operator = { ...GRANTS.principal, principalId: 'other-operator' };
    await integrationPool.query(
      `INSERT INTO "${integrationSchema}".principal_grants
        (principal_id, principal_type, tenant_access) VALUES ($1, $2, $3::jsonb)`,
      [
        operator.principalId,
        operator.principalType,
        JSON.stringify([
          {
            tenantId,
            allowedActions: [],
            projectAccess: [
              { projectId, allowedActions: ['project:update'], environmentAccess: [] },
            ],
          },
        ]),
      ]
    );
    const command = { tenantId, projectId, environmentId: 'qa', principal: GRANTS.principal };
    const results = await Promise.all([
      integrationRepository.createEnvironment(command, () => true),
      integrationRepository.createEnvironment({ ...command, principal: operator }, () => true),
    ]);
    expect(results.map((result) => result.kind).sort()).toEqual(['created', 'environment_exists']);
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
