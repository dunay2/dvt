/** Prove optimistic updates and project isolation against a private PostgreSQL schema. */
import { randomUUID } from 'node:crypto';

import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { EmbeddedPrincipalGrantRepository } from '../../../src/infrastructure/auth/embeddedPrincipalGrantRepository.js';
import { EmbeddedProjectOnboardingRepository } from '../../../src/infrastructure/auth/embeddedProjectOnboardingRepository.js';
import { PostgresProjectGitHubBindingStore } from '../../../src/infrastructure/projectGitHub/PostgresProjectGitHubBindingStore.js';

const url = process.env['DVT_PG_URL'] ?? process.env['DATABASE_URL'];
const schema = 'it_github_' + randomUUID().replaceAll('-', '');
const scope = { tenantId: 't1', projectId: 'data' };
const binding = {
  installationId: '11',
  repositoryId: '24',
  fullName: 'sample/warehouse',
  branch: 'main',
};
const owner = { principalType: 'user' as const, principalId: 'a' };

describe.skipIf(!url)('Postgres project GitHub binding', () => {
  const pool = new Pool({ connectionString: url });
  const store = new PostgresProjectGitHubBindingStore(pool, schema);
  beforeAll(async () => {
    await new EmbeddedPrincipalGrantRepository(pool, schema).migrate();
    await new EmbeddedProjectOnboardingRepository(pool, schema).migrate();
    await store.migrate();
    await store.migrate();
    await pool.query(
      `INSERT INTO "${schema}".projects (tenant_id,project_id,name,created_by_type,created_by_id) VALUES ('t1','data','Data','user','a'),('t2','data','Data','user','b')`
    );
    await pool.query(
      `INSERT INTO "${schema}".principal_grants (principal_id,principal_type,tenant_access) VALUES ('a','user','[]'::jsonb)`
    );
  });
  afterAll(async () => {
    try {
      await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      await pool.end();
    }
  });
  it('accepts one concurrent update, rejects revoked writers and isolates tenant-wide project identities', async () => {
    const eligible = (snapshot: unknown): boolean => snapshot != null;
    expect(await store.read(scope)).toBeNull();
    expect(
      (await store.save({ scope, binding, expected: 0, principal: owner }, eligible)).revision
    ).toBe(1);
    const results = await Promise.allSettled(
      ['release/v1', 'release/v2'].map((branch) =>
        store.save(
          { scope, binding: { ...binding, branch }, expected: 1, principal: owner },
          eligible
        )
      )
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { reason: 'revision_conflict' },
    });
    const current = await store.read(scope);
    expect(current?.revision).toBe(2);
    await expect(
      store.save({ scope, binding, expected: 2, principal: owner }, () => false)
    ).rejects.toMatchObject({ reason: 'project_forbidden' });
    expect(await store.read(scope)).toEqual(current);
    expect(await store.read({ ...scope, tenantId: 't2' })).toBeNull();
  });
});
