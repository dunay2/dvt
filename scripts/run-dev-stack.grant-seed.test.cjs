const test = require('node:test');
const assert = require('node:assert/strict');

const { LOCAL_PROTECTED_RUNTIME_PROJECT_ACTIONS } = require('./run-dev-stack.auth.cjs');
const { seedLocalProtectedRuntimeGrant } = require('./run-dev-stack.grant-seed.cjs');

test('seedLocalProtectedRuntimeGrant preserves the project catalog referent for the granted workspace', async () => {
  const queries = [];
  const client = {
    connect: async () => undefined,
    end: async () => undefined,
    query: async (sql, params = []) => {
      queries.push({ sql, params });
      return { rowCount: 1 };
    },
  };

  await seedLocalProtectedRuntimeGrant(
    {
      databaseUrl: 'postgresql://proof:proof@127.0.0.1:5432/proof',
      schema: 'proof_schema',
      principalId: 'principal-proof',
      tenantActions: ['workspace:graph-draft:view'],
      workspaceScope: {
        tenantId: 'tenant-proof',
        projectId: 'project-proof',
        environmentId: 'dev',
      },
      additionalEnvironmentIds: ['project-files-proof', 'dev', 'project-files-proof'],
    },
    {
      createClient: () => client,
    }
  );

  assert.equal(queries.length, 4);
  assert.equal(queries[0].sql, 'BEGIN');
  assert.match(queries[1].sql, /INSERT INTO "proof_schema"\.projects/);
  assert.deepEqual(queries[1].params, [
    'tenant-proof',
    'project-proof',
    'project-proof',
    'principal-proof',
  ]);
  assert.match(queries[2].sql, /INSERT INTO "proof_schema"\.principal_grants/);
  assert.deepEqual(JSON.parse(queries[2].params[1]), [
    {
      tenantId: 'tenant-proof',
      allowedActions: ['workspace:graph-draft:view'],
      projectAccess: [
        {
          projectId: 'project-proof',
          allowedActions: [],
          environmentAccess: [
            { environmentId: 'dev', allowedActions: [] },
            { environmentId: 'project-files-proof', allowedActions: [] },
          ],
        },
      ],
    },
  ]);
  assert.equal(queries[3].sql, 'COMMIT');
});

test('restarting the developer stack preserves existing projects and grants only the requested project action', async () => {
  const project = { projectId: 'other', allowedActions: ['old'], environmentAccess: [] };
  const tenantAccess = [{ tenantId: 'tenant', allowedActions: [], projectAccess: [project] }];
  let stored;
  const client = {
    connect: async () => {},
    end: async () => {},
    query: async (sql, params) => {
      if (sql.includes('SELECT tenant_access')) return { rows: [{ tenant_access: tenantAccess }] };
      if (sql.includes('SET tenant_access')) stored = JSON.parse(params[1]);
      return { rowCount: 0 };
    },
  };
  await seedLocalProtectedRuntimeGrant(
    {
      databaseUrl: 'unused',
      principalId: 'local',
      tenantActions: [],
      projectActions: LOCAL_PROTECTED_RUNTIME_PROJECT_ACTIONS,
      workspaceScope: { tenantId: 'tenant', projectId: 'active', environmentId: 'dev' },
    },
    { createClient: () => client }
  );
  assert.deepEqual(stored[0].allowedActions, []);
  assert.deepEqual(stored[0].projectAccess, [
    project,
    {
      projectId: 'active',
      allowedActions: ['project:update'],
      environmentAccess: [{ environmentId: 'dev', allowedActions: [] }],
    },
  ]);
});

test('seedLocalProtectedRuntimeGrant rolls back when project catalog seeding fails', async () => {
  const queries = [];
  const client = {
    connect: async () => undefined,
    end: async () => {
      queries.push({ sql: 'END', params: [] });
    },
    query: async (sql, params = []) => {
      queries.push({ sql, params });
      if (sql.includes('.projects')) {
        throw new Error('project catalog unavailable');
      }
    },
  };

  await assert.rejects(
    seedLocalProtectedRuntimeGrant(
      {
        databaseUrl: 'postgresql://proof:proof@127.0.0.1:5432/proof',
        schema: 'proof_schema',
        principalId: 'principal-proof',
        tenantActions: ['workspace:graph-draft:view'],
        workspaceScope: {
          tenantId: 'tenant-proof',
          projectId: 'project-proof',
          environmentId: 'dev',
        },
      },
      {
        createClient: () => client,
      }
    ),
    /project catalog unavailable/
  );

  assert.equal(queries[0].sql, 'BEGIN');
  assert.match(queries[1].sql, /INSERT INTO "proof_schema"\.projects/);
  assert.equal(queries[2].sql, 'ROLLBACK');
  assert.equal(queries[3].sql, 'END');
});
