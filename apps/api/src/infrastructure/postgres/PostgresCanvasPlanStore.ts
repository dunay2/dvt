/** Persist typed, content-checked planner receipts in Raven's database. */
import {
  CANVAS_POSTGRES_PLAN_HISTORY_LIMIT,
  CanvasPostgresPlanEvidenceSchema,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import type { Pool } from 'pg';

import {
  CanvasPlanUnavailable,
  type ICanvasPostgresPlanStore,
  type StoredCanvasPlan,
} from '../../application/ports/canvasPostgresPlanStore.js';

const fields = 'request_id,binding_sha256,content_sha256,evidence';
const scoped = 'tenant_id=$1 AND project_id=$2 AND environment_id=$3';
type Row = {
  request_id: string;
  binding_sha256: string;
  content_sha256: string;
  evidence: unknown;
};

function coordinates(scope: WorkspaceGraphDraftScope): string[] {
  return [scope.tenantId, scope.projectId, scope.environmentId];
}

function decode(row: Row): StoredCanvasPlan {
  const verified = CanvasPostgresPlanEvidenceSchema.safeParse(row.evidence);
  if (!verified.success || verified.data.requestId !== row.request_id)
    throw new CanvasPlanUnavailable('history_unavailable');
  const record = { bindingSha256: row.binding_sha256, evidence: verified.data };
  if (sha256HexUtf8(jcsCanonicalize(record)) !== row.content_sha256)
    throw new CanvasPlanUnavailable('history_unavailable');
  return record;
}

export class PostgresCanvasPlanStore implements ICanvasPostgresPlanStore {
  private readonly table: string;
  private readonly schema: string;

  constructor(
    private readonly pool: Pool,
    schema: string
  ) {
    this.schema = '"' + schema.replaceAll('"', '""') + '"';
    this.table = this.schema + '.canvas_postgres_plans';
  }

  async migrate(): Promise<void> {
    await this.pool.query('CREATE SCHEMA IF NOT EXISTS ' + this.schema);
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS ${this.table} (
        tenant_id TEXT NOT NULL, project_id TEXT NOT NULL, environment_id TEXT NOT NULL,
        request_id UUID NOT NULL, binding_sha256 TEXT NOT NULL, content_sha256 TEXT NOT NULL,
        evidence JSONB NOT NULL, ordinal BIGINT GENERATED ALWAYS AS IDENTITY,
        PRIMARY KEY (tenant_id,project_id,environment_id,request_id)
      )
    `);
    await this.pool.query(`
      CREATE INDEX IF NOT EXISTS canvas_postgres_plan_history ON ${this.table}
        (tenant_id,project_id,environment_id,binding_sha256,ordinal DESC)
    `);
  }

  async find(scope: WorkspaceGraphDraftScope, requestId: string): Promise<StoredCanvasPlan | null> {
    const result = await this.pool.query<Row>(
      `SELECT ${fields} FROM ${this.table} WHERE ${scoped} AND request_id=$4`,
      [...coordinates(scope), requestId]
    );
    return result.rows[0] ? decode(result.rows[0]) : null;
  }

  async append(record: StoredCanvasPlan): Promise<StoredCanvasPlan> {
    const evidence = CanvasPostgresPlanEvidenceSchema.parse(record.evidence);
    const { scope, requestId } = evidence;
    const digest = sha256HexUtf8(jcsCanonicalize(record));
    const result = await this.pool.query<Row>(
      `
      INSERT INTO ${this.table}(tenant_id,project_id,environment_id,${fields})
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT DO NOTHING RETURNING ${fields}
    `,
      [...coordinates(scope), requestId, record.bindingSha256, digest, evidence]
    );
    if (result.rows[0]) return decode(result.rows[0]);
    const winner = await this.find(scope, requestId);
    if (!winner) throw new CanvasPlanUnavailable('history_unavailable');
    return winner;
  }

  async list(
    scope: WorkspaceGraphDraftScope,
    bindingSha256: string
  ): Promise<readonly StoredCanvasPlan[]> {
    const result = await this.pool.query<Row>(
      `
      SELECT ${fields} FROM ${this.table} WHERE ${scoped} AND binding_sha256=$4
      ORDER BY ordinal DESC LIMIT $5
    `,
      [...coordinates(scope), bindingSha256, CANVAS_POSTGRES_PLAN_HISTORY_LIMIT]
    );
    return result.rows.map(decode);
  }
}
