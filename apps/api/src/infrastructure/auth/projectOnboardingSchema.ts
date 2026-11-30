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
