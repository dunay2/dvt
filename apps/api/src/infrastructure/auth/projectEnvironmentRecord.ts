/** Persist each project environment independently of the grants that authorize it. */
import { escapeIdentifier, type PoolClient } from 'pg';

import type { PrincipalGrantSnapshot } from '../../application/ports/principalGrantRepository.js';
import type {
  CreateProjectEnvironmentCommand,
  CreateProjectEnvironmentOutcome,
} from '../../application/ports/projectOnboarding.js';

export async function insertProjectEnvironmentRecord(
  client: Pick<PoolClient, 'query'>,
  schema: string,
  command: CreateProjectEnvironmentCommand
): Promise<boolean> {
  const result = await client.query(
    `INSERT INTO ${escapeIdentifier(schema)}.project_environments (tenant_id, project_id, environment_id)
     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [command.tenantId, command.projectId, command.environmentId]
  );
  return result.rowCount === 1;
}

export async function createProjectEnvironmentRecord(
  client: Pick<PoolClient, 'query'>,
  schema: string,
  command: CreateProjectEnvironmentCommand,
  {
    grants,
    saveGrants,
  }: Readonly<{
    grants: PrincipalGrantSnapshot;
    saveGrants: (next: PrincipalGrantSnapshot) => Promise<void>;
  }>
): Promise<CreateProjectEnvironmentOutcome> {
  const { tenantId, projectId, environmentId } = command;
  const tenant = grants.tenantAccess.find((grant) => grant.tenantId === tenantId);
  if (tenant == null) return { kind: 'forbidden' };
  const project = tenant.projectAccess.find((grant) => grant.projectId === projectId);
  if (project == null) return { kind: 'forbidden' };

  const { rows } = await client.query<{ name: string }>(
    `SELECT name FROM ${escapeIdentifier(schema)}.projects
     WHERE tenant_id = $1 AND project_id = $2 FOR KEY SHARE`,
    [tenantId, projectId]
  );
  if (rows[0] == null) return { kind: 'project_not_found' };
  const workspace = { tenantId, projectId, projectName: rows[0].name, environmentId };
  if (project.environmentAccess.some((grant) => grant.environmentId === environmentId))
    return { kind: 'replayed', workspace };
  if (!(await insertProjectEnvironmentRecord(client, schema, command)))
    return { kind: 'environment_exists' };

  await saveGrants(withEnvironmentMembership(grants, tenant, project, environmentId));
  return { kind: 'created', workspace };
}

type TenantGrant = PrincipalGrantSnapshot['tenantAccess'][number];

function withEnvironmentMembership(
  grants: PrincipalGrantSnapshot,
  tenant: TenantGrant,
  project: TenantGrant['projectAccess'][number],
  environmentId: string
): PrincipalGrantSnapshot {
  const updatedProject = {
    ...project,
    environmentAccess: [...project.environmentAccess, { environmentId, allowedActions: [] }],
  };
  const updatedTenant = {
    ...tenant,
    projectAccess: tenant.projectAccess.map((grant) =>
      grant === project ? updatedProject : grant
    ),
  };
  return {
    ...grants,
    tenantAccess: grants.tenantAccess.map((grant) => (grant === tenant ? updatedTenant : grant)),
  };
}
