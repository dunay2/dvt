/** Immutable worksheet text belongs to the confirmed model, never to its executable document. */
import { ModelSqlDigestSchema, type WorkspaceGraphDraftScope } from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import type { Pool, PoolClient } from 'pg';

import type {
  IWorkspaceGraphDraftStore,
  WorksheetOriginTarget,
} from '../../application/ports/workspaceGraphDraft.js';

export async function installWorksheetOrigins(pool: Pool, schema: string) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${schema}.worksheet_model_origins (
      tenant_id TEXT NOT NULL, project_id TEXT NOT NULL, environment_id TEXT NOT NULL,
      canvas_id TEXT NOT NULL, model_id TEXT NOT NULL, principal_id TEXT NOT NULL,
      revision TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL,
      sql_text TEXT NOT NULL, sql_sha256 TEXT NOT NULL,
      PRIMARY KEY (tenant_id, project_id, environment_id, canvas_id, model_id),
      FOREIGN KEY (tenant_id, project_id, environment_id)
        REFERENCES ${schema}.workspace_graph_drafts ON DELETE CASCADE
    )`);
}

export async function saveWorksheetOrigin(
  client: PoolClient,
  schema: string,
  input: Parameters<IWorkspaceGraphDraftStore['save']>[0]
) {
  const { scope, worksheetOrigin: source, draft } = input;
  const keys = [scope.tenantId, scope.projectId, scope.environmentId];
  const models = (draft.canvases ?? [draft]).flatMap(({ canvas, nodes }) =>
    nodes
      .filter((node) => node.role === 'transform')
      .map((node) => ({ canvas_id: canvas.id, model_id: node.id }))
  );
  await client.query(
    `
    DELETE FROM ${schema}.worksheet_model_origins o
    WHERE tenant_id=$1 AND project_id=$2 AND environment_id=$3 AND NOT EXISTS (
      SELECT 1 FROM jsonb_to_recordset($4::jsonb) AS live(canvas_id text,model_id text)
      WHERE live.canvas_id=o.canvas_id AND live.model_id=o.model_id
    )`,
    [...keys, JSON.stringify(models)]
  );
  if (!source) return;
  await client.query(
    `
    INSERT INTO ${schema}.worksheet_model_origins
      (tenant_id, project_id, environment_id, canvas_id, model_id, principal_id,
       revision, created_at, sql_text, sql_sha256)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      ...keys,
      source.canvasId,
      source.transformNodeId,
      source.principalId,
      input.revision,
      input.nowIso,
      source.sql,
      source.sqlSha256,
    ]
  );
}

export async function readWorksheetOrigin(
  pool: Pool,
  schema: string,
  scope: WorkspaceGraphDraftScope,
  target: WorksheetOriginTarget
) {
  const { rows } = await pool.query<{
    sql_text: string;
    sql_sha256: string;
    revision: string;
    created_at: Date;
  }>(
    `
    SELECT sql_text, sql_sha256, revision, created_at FROM ${schema}.worksheet_model_origins
    WHERE tenant_id=$1 AND project_id=$2 AND environment_id=$3
      AND canvas_id=$4 AND model_id=$5 AND principal_id=$6`,
    [
      scope.tenantId,
      scope.projectId,
      scope.environmentId,
      target.canvasId,
      target.transformNodeId,
      target.principalId,
    ]
  );
  const row = rows[0];
  if (!row || sha256HexUtf8(row.sql_text) !== row.sql_sha256) return;
  return {
    sql: row.sql_text,
    sqlSha256: ModelSqlDigestSchema.parse(row.sql_sha256),
    revision: row.revision,
    createdAt: row.created_at.toISOString(),
    principalId: target.principalId,
  };
}
