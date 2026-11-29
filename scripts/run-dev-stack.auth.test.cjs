const test = require('node:test');
const assert = require('node:assert/strict');

const {
  LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS,
  LOCAL_PROTECTED_RUNTIME_PROJECT_ACTIONS,
  resolveDevWorkspaceScope,
  seedLocalProtectedRuntimeGrant,
  shouldBootstrapLocalProtectedRuntimeAuth,
  startLocalProtectedRuntimeAuth,
} = require('./run-dev-stack.auth.cjs');

function decodeJwtPayload(token) {
  const parts = token.split('.');
  assert.equal(parts.length, 3, 'expected a signed JWT with three segments');
  return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
}

test('resolveDevWorkspaceScope falls back to the canonical api-mode workspace defaults', () => {
  assert.deepEqual(resolveDevWorkspaceScope({}), {
    tenantId: 'tenant',
    projectId: 'project',
    environmentId: 'dev',
  });
});

test('resolveDevWorkspaceScope prefers explicit frontend workspace defaults when provided', () => {
  assert.deepEqual(
    resolveDevWorkspaceScope({
      VITE_DEFAULT_TENANT_ID: 'tenant-local',
      VITE_DEFAULT_PROJECT_ID: 'project-local',
      VITE_DEFAULT_ENVIRONMENT_ID: 'stage',
    }),
    {
      tenantId: 'tenant-local',
      projectId: 'project-local',
      environmentId: 'stage',
    }
  );
});

test('shouldBootstrapLocalProtectedRuntimeAuth only when the protected-runtime OIDC posture is absent', () => {
  assert.equal(shouldBootstrapLocalProtectedRuntimeAuth({}), true);
  assert.equal(
    shouldBootstrapLocalProtectedRuntimeAuth({
      OIDC_JWKS_URI: 'http://127.0.0.1:4010/.well-known/jwks.json',
      OIDC_ISSUER: 'https://issuer.example/',
      OIDC_AUDIENCE: 'dvt-api',
    }),
    false
  );
});

test('local protected-runtime tenant actions include workspace authoring, files, plugins, and source import', () => {
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('project:create'));
  assert.ok(!LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('project:update'));
  assert.deepEqual(LOCAL_PROTECTED_RUNTIME_PROJECT_ACTIONS, ['project:update']);
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:graph-draft:view'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:graph-draft:save'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:files:view'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:files:save'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:diff:view'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:plugins:view'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:source-import:view'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:source-connection:create'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:source-connection:rename'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:source-connection:test'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:source-import:import'));
});

test('local selected-principal SQL scopes are carried by the authentic signed session', async () => {
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:sql:execute'));
  assert.ok(LOCAL_PROTECTED_RUNTIME_TENANT_ACTIONS.includes('workspace:sql-history:view'));
  const bootstrap = await startLocalProtectedRuntimeAuth({
    env: { DVT_DEV_PRINCIPAL_ID: 'sql-proof-only' },
  });
  try {
    const payload = decodeJwtPayload(bootstrap.webEnv.VITE_API_BEARER_TOKEN);
    assert.equal(payload.sub, 'sql-proof-only');
    assert.ok(payload.scope.split(' ').includes('workspace:sql:execute'));
    assert.ok(payload.scope.split(' ').includes('workspace:sql-history:view'));
  } finally {
    await bootstrap.close();
  }
});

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

test('startLocalProtectedRuntimeAuth provides OIDC env and a bearer token for the coordinated dev stack', async () => {
  const bootstrap = await startLocalProtectedRuntimeAuth({
    env: {
      DVT_DEV_PRINCIPAL_ID: 'principal-dev-test',
      VITE_DEFAULT_TENANT_ID: 'tenant-dev-test',
      VITE_DEFAULT_PROJECT_ID: 'project-dev-test',
      VITE_DEFAULT_ENVIRONMENT_ID: 'dev-test',
    },
  });

  try {
    assert.match(
      bootstrap.oidcEnv.OIDC_JWKS_URI,
      /^http:\/\/127\.0\.0\.1:\d+\/\.well-known\/jwks\.json$/
    );
    assert.equal(bootstrap.oidcEnv.OIDC_ISSUER, 'https://issuer.local.dvt/');
    assert.equal(bootstrap.oidcEnv.OIDC_AUDIENCE, 'dvt-api');
    assert.equal(bootstrap.oidcEnv.OIDC_ALGORITHMS, 'RS256');
    assert.equal(bootstrap.webEnv.VITE_API_BEARER_TOKEN.split('.').length, 3);
    assert.equal(bootstrap.principalId, 'principal-dev-test');
    assert.deepEqual(bootstrap.workspaceScope, {
      tenantId: 'tenant-dev-test',
      projectId: 'project-dev-test',
      environmentId: 'dev-test',
    });
  } finally {
    await bootstrap.close();
  }
});

test('startLocalProtectedRuntimeAuth issues a tenant-bound grant-governed token by default', async () => {
  const bootstrap = await startLocalProtectedRuntimeAuth();

  try {
    const payload = decodeJwtPayload(bootstrap.webEnv.VITE_API_BEARER_TOKEN);
    assert.equal(typeof payload.iat, 'number');
    assert.equal(typeof payload.exp, 'number');
    assert.equal(payload.exp - payload.iat, 24 * 60 * 60);
    assert.deepEqual(payload.tenant_ids, ['tenant']);
    assert.deepEqual(payload.project_ids, []);
  } finally {
    await bootstrap.close();
  }
});

test('startLocalProtectedRuntimeAuth publishes tenant actions for frontend permissions', async () => {
  const bootstrap = await startLocalProtectedRuntimeAuth();

  try {
    const payload = decodeJwtPayload(bootstrap.webEnv.VITE_API_BEARER_TOKEN);
    const scopes = typeof payload.scope === 'string' ? payload.scope.split(' ') : [];

    assert.ok(scopes.includes('dvt:runtime'));
    assert.ok(scopes.includes('run:start'));
    assert.ok(scopes.includes('workspace:graph-draft:view'));
    assert.ok(scopes.includes('workspace:graph-draft:save'));
    assert.ok(scopes.includes('workspace:files:save'));
    assert.ok(scopes.includes('workspace:diff:view'));
    assert.ok(scopes.includes('workspace:plugins:view'));
    assert.ok(scopes.includes('workspace:source-import:view'));
    assert.ok(scopes.includes('workspace:source-connection:create'));
    assert.ok(scopes.includes('workspace:source-connection:rename'));
    assert.ok(scopes.includes('workspace:source-connection:test'));
    assert.ok(scopes.includes('workspace:source-import:import'));
  } finally {
    await bootstrap.close();
  }
});

test('startLocalProtectedRuntimeAuth can issue a token for a second governed principal', async () => {
  const bootstrap = await startLocalProtectedRuntimeAuth();

  try {
    const issued = await bootstrap.issueBearerToken({
      principalId: 'principal-without-run-start',
    });
    const payload = decodeJwtPayload(issued.bearerToken);

    assert.equal(payload.sub, 'principal-without-run-start');
    assert.deepEqual(payload.tenant_ids, ['tenant']);
  } finally {
    await bootstrap.close();
  }
});

test('startLocalProtectedRuntimeAuth can assert additional live-proof project ids', async () => {
  const bootstrap = await startLocalProtectedRuntimeAuth({
    env: {
      VITE_DEFAULT_PROJECT_ID: 'project-dev-test',
    },
    additionalProjectIds: ['project-dev-test-dynamic-a', 'project-dev-test-dynamic-b'],
  });

  try {
    const payload = decodeJwtPayload(bootstrap.webEnv.VITE_API_BEARER_TOKEN);
    assert.deepEqual(payload.project_ids, [
      'project-dev-test',
      'project-dev-test-dynamic-a',
      'project-dev-test-dynamic-b',
    ]);
  } finally {
    await bootstrap.close();
  }
});

test('startLocalProtectedRuntimeAuth preserves an explicit project assertion upper bound', async () => {
  const bootstrap = await startLocalProtectedRuntimeAuth({
    assertedProjectIds: ['project-explicit'],
  });

  try {
    const payload = decodeJwtPayload(bootstrap.webEnv.VITE_API_BEARER_TOKEN);
    assert.deepEqual(payload.project_ids, ['project-explicit']);
  } finally {
    await bootstrap.close();
  }
});

test('startLocalProtectedRuntimeAuth exposes a local token refresh endpoint', async () => {
  const bootstrap = await startLocalProtectedRuntimeAuth();

  try {
    const refreshUrl = bootstrap.webEnv.VITE_API_BEARER_TOKEN_REFRESH_URL;
    assert.match(refreshUrl, /^http:\/\/127\.0\.0\.1:\d+\/__dvt\/local-protected-runtime\/token$/);

    await new Promise((resolve) => setTimeout(resolve, 1100));
    const response = await fetch(refreshUrl, {
      method: 'POST',
      headers: { Accept: 'application/json' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), '*');

    const body = await response.json();
    assert.equal(typeof body.bearerToken, 'string');
    assert.notEqual(body.bearerToken, bootstrap.webEnv.VITE_API_BEARER_TOKEN);

    const payload = decodeJwtPayload(body.bearerToken);
    assert.equal(payload.exp - payload.iat, 24 * 60 * 60);
  } finally {
    await bootstrap.close();
  }
});

test('startLocalProtectedRuntimeAuth honors an explicit dev bearer-token TTL override', async () => {
  const bootstrap = await startLocalProtectedRuntimeAuth({
    env: {
      DVT_DEV_PROTECTED_RUNTIME_TOKEN_TTL_SECONDS: '7200',
    },
  });

  try {
    const payload = decodeJwtPayload(bootstrap.webEnv.VITE_API_BEARER_TOKEN);
    assert.equal(payload.exp - payload.iat, 7200);
  } finally {
    await bootstrap.close();
  }
});
