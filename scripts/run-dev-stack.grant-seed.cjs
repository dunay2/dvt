/** Seed the local development workspace and merge its grant in one database transaction. */
const { Client, escapeIdentifier } = require('pg');

function mergeGrantList(existing, additions, id, merge) {
  const result = new Map(existing.map((grant) => [grant[id], grant]));
  for (const addition of additions) {
    const previous = result.get(addition[id]);
    result.set(addition[id], previous === undefined ? addition : merge(previous, addition));
  }
  return [...result.values()];
}

function mergeGrantActions(previous, addition) {
  return {
    ...previous,
    allowedActions: [...new Set([...previous.allowedActions, ...addition.allowedActions])],
  };
}

function mergeProjectGrant(previous, addition) {
  return {
    ...mergeGrantActions(previous, addition),
    environmentAccess: mergeGrantList(
      previous.environmentAccess,
      addition.environmentAccess,
      'environmentId',
      mergeGrantActions
    ),
  };
}

function mergeTenantGrant(previous, addition) {
  return {
    ...mergeGrantActions(previous, addition),
    projectAccess: mergeGrantList(
      previous.projectAccess,
      addition.projectAccess,
      'projectId',
      mergeProjectGrant
    ),
  };
}

async function storeSeedGrant(client, schema, principalId, tenantAccess) {
  const table = `${schema}.principal_grants`;
  const inserted = await client.query(
    `INSERT INTO ${table} (principal_id, principal_type, suspended, tenant_access)
     VALUES ($1, 'user', FALSE, $2::jsonb) ON CONFLICT (principal_id, principal_type) DO NOTHING`,
    [principalId, JSON.stringify(tenantAccess)]
  );
  if (inserted.rowCount > 0) return;
  const result = await client.query(
    `SELECT tenant_access FROM ${table} WHERE principal_id = $1 AND principal_type = 'user' FOR UPDATE`,
    [principalId]
  );
  const merged = mergeGrantList(
    result.rows[0].tenant_access,
    tenantAccess,
    'tenantId',
    mergeTenantGrant
  );
  await client.query(
    `UPDATE ${table} SET tenant_access = $2::jsonb, updated_at = now()
     WHERE principal_id = $1 AND principal_type = 'user' AND tenant_access IS DISTINCT FROM $2::jsonb`,
    [principalId, JSON.stringify(merged)]
  );
}

async function seedLocalProtectedRuntimeGrant(
  args,
  deps = { createClient: (options) => new Client(options) }
) {
  const schema = (typeof args.schema === 'string' && args.schema.trim()) || 'dvt';
  const namespace = escapeIdentifier(schema);
  const tenantAccess = [
    {
      tenantId: args.workspaceScope.tenantId,
      allowedActions: [...args.tenantActions],
      projectAccess: [
        {
          projectId: args.workspaceScope.projectId,
          allowedActions: args.projectActions ?? [],
          environmentAccess: [
            ...new Set([
              args.workspaceScope.environmentId,
              ...(args.additionalEnvironmentIds ?? []),
            ]),
          ].map((environmentId) => ({ environmentId, allowedActions: [] })),
        },
      ],
    },
  ];
  const client = deps.createClient({ connectionString: args.databaseUrl });

  await client.connect();

  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO ${namespace}.projects
         (tenant_id, project_id, name, created_by_id, created_by_type)
       VALUES ($1, $2, $3, $4, 'user')
       ON CONFLICT (tenant_id, project_id) DO NOTHING`,
      [
        args.workspaceScope.tenantId,
        args.workspaceScope.projectId,
        args.workspaceScope.projectId,
        args.principalId,
      ]
    );
    await storeSeedGrant(client, namespace, args.principalId, tenantAccess);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }

  return {
    principalId: args.principalId,
    schema,
    tenantActions: [...args.tenantActions],
    workspaceScope: args.workspaceScope,
  };
}

module.exports = { seedLocalProtectedRuntimeGrant };
