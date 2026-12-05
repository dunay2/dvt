import { PROJECT_DESCRIPTION_MAX_LENGTH } from '@dvt/contracts';
import { escapeIdentifier, type Pool } from 'pg';

export async function migrateProjectOnboarding(
  pool: Pick<Pool, 'query'>,
  schema: string
): Promise<void> {
  const namespace = escapeIdentifier(schema);
  await pool.query(`CREATE SCHEMA IF NOT EXISTS ${namespace};`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${namespace}.projects (
      tenant_id       TEXT        NOT NULL,
      project_id      TEXT        NOT NULL,
      name             TEXT        NOT NULL,
      created_by_id   TEXT        NOT NULL,
      created_by_type TEXT        NOT NULL,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (tenant_id, project_id)
    );
  `);
  await pool.query(`
    ALTER TABLE ${namespace}.projects
      ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= ${PROJECT_DESCRIPTION_MAX_LENGTH}),
      ADD COLUMN IF NOT EXISTS metadata_revision INTEGER NOT NULL DEFAULT 0 CHECK (metadata_revision >= 0);
  `);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS projects_tenant_name_key
      ON ${namespace}.projects (tenant_id, lower(name));
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${namespace}.project_environments (
      tenant_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      environment_id TEXT NOT NULL,
      PRIMARY KEY (tenant_id, project_id, environment_id),
      FOREIGN KEY (tenant_id, project_id)
        REFERENCES ${namespace}.projects (tenant_id, project_id) ON DELETE CASCADE
    );
  `);
  await pool.query(`
    INSERT INTO ${namespace}.project_environments (tenant_id, project_id, environment_id)
    SELECT DISTINCT project.tenant_id, project.project_id, environment_grant->>'environmentId'
    FROM ${namespace}.principal_grants AS principal
    CROSS JOIN LATERAL jsonb_array_elements(principal.tenant_access) AS tenant_grant
    CROSS JOIN LATERAL jsonb_array_elements(tenant_grant->'projectAccess') AS project_grant
    CROSS JOIN LATERAL jsonb_array_elements(project_grant->'environmentAccess') AS environment_grant
    JOIN ${namespace}.projects AS project
      ON project.tenant_id = tenant_grant->>'tenantId'
     AND project.project_id = project_grant->>'projectId'
    WHERE NULLIF(environment_grant->>'environmentId', '') IS NOT NULL
    ON CONFLICT DO NOTHING;
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${namespace}.project_creation_idempotency (
      principal_id     TEXT  NOT NULL,
      principal_type   TEXT  NOT NULL,
      idempotency_key  TEXT  NOT NULL,
      request_hash     TEXT  NOT NULL,
      response_json    JSONB NOT NULL,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (principal_id, principal_type, idempotency_key)
    );
  `);
}
