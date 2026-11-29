import type { ProjectDescriptor } from '@dvt/contracts';
import { escapeIdentifier, type Pool } from 'pg';

import type { PrincipalGrantSnapshot } from '../../application/ports/principalGrantRepository.js';
import type { GrantedProjectCatalog } from '../../application/ports/projectOnboarding.js';
import type { AuthenticatedPrincipal } from '../../domain/auth/types.js';

interface ProjectRow {
  tenant_id: string;
  project_id: string;
  name: string;
  description: string;
  metadata_revision: number;
}

type ProjectReference = Readonly<{
  tenantId: string;
  projectId: string;
  environmentIds: readonly string[];
}>;

export async function readGrantedProjectCatalog(
  pool: Pick<Pool, 'query'>,
  schema: string,
  grants: PrincipalGrantSnapshot | null,
  principal: AuthenticatedPrincipal
): Promise<GrantedProjectCatalog> {
  if (grants === null || grants.suspended) {
    return { grantSnapshot: grants, tenantIds: [], projects: [], integrityFindings: [] };
  }

  const visibleTenants = grants.tenantAccess.filter((tenant) =>
    isAssertedValueAllowed(principal.assertedTenantIds, tenant.tenantId)
  );
  const references = visibleTenants.flatMap((tenant) =>
    tenant.projectAccess
      .filter((project) => isAssertedValueAllowed(principal.assertedProjectIds, project.projectId))
      .map((project) => ({
        tenantId: tenant.tenantId,
        projectId: project.projectId,
        environmentIds: project.environmentAccess.map((environment) => environment.environmentId),
      }))
  );
  const rows = await loadProjectRows(pool, schema, references);
  const rowByProject = new Map(rows.map((row) => [projectKey(row.tenant_id, row.project_id), row]));
  const projects: ProjectDescriptor[] = [];
  const integrityFindings: GrantedProjectCatalog['integrityFindings'][number][] = [];

  for (const reference of references) {
    const row = rowByProject.get(projectKey(reference.tenantId, reference.projectId));
    if (row === undefined) {
      integrityFindings.push({
        kind: 'missing_project_record',
        tenantId: reference.tenantId,
        projectId: reference.projectId,
      });
      continue;
    }
    projects.push({
      tenantId: reference.tenantId,
      projectId: reference.projectId,
      name: row.name,
      description: row.description,
      metadataRevision: row.metadata_revision,
      environmentIds: [...reference.environmentIds].sort(),
    });
  }

  return {
    grantSnapshot: grants,
    tenantIds: visibleTenants.map((tenant) => tenant.tenantId),
    projects,
    integrityFindings,
  };
}

async function loadProjectRows(
  pool: Pick<Pool, 'query'>,
  schema: string,
  references: readonly ProjectReference[]
): Promise<readonly ProjectRow[]> {
  if (references.length === 0) {
    return [];
  }
  const result = await pool.query<ProjectRow>(
    `WITH requested(tenant_id, project_id) AS (
       SELECT * FROM UNNEST($1::text[], $2::text[])
     )
     SELECT project.tenant_id, project.project_id, project.name, project.description, project.metadata_revision
       FROM ${escapeIdentifier(schema)}.projects AS project
       JOIN requested
         ON requested.tenant_id = project.tenant_id
        AND requested.project_id = project.project_id`,
    [
      references.map((reference) => reference.tenantId),
      references.map((reference) => reference.projectId),
    ]
  );
  return result.rows;
}

function isAssertedValueAllowed(assertedValues: readonly string[], value: string): boolean {
  return assertedValues.length === 0 || assertedValues.includes(value);
}

function projectKey(tenantId: string, projectId: string): string {
  return `${tenantId}\u0000${projectId}`;
}
