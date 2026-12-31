/** Scoped storage and compare-and-swap for digest-bound Canvas evidence. */
import type { WorkspaceGraphDraftScope } from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import type { Pool } from 'pg';

import { CanvasPlanUnavailable } from '../../application/ports/canvasPostgresPlanStore.js';

type Stored<T> = Readonly<{ bindingSha256: string; evidence: T }>;
type Definition<T> = Readonly<{
  table: 'canvas_postgres_plans' | 'canvas_postgres_experiments';
  index: 'canvas_postgres_plan_history' | 'canvas_postgres_experiment_history';
  limit: number;
  parse(input: unknown): T;
  id(evidence: T): string;
}>;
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

export class PostgresCanvasEvidenceStore<T extends { scope: WorkspaceGraphDraftScope }> {
  private readonly schema: string;
  private readonly table: string;
  constructor(
    private readonly pool: Pool,
    schema: string,
    private readonly definition: Definition<T>
  ) {
    this.schema = '"' + schema.replaceAll('"', '""') + '"';
    this.table = this.schema + '.' + definition.table;
  }
  private decode(row: Row): Stored<T> {
    const evidence = this.definition.parse(row.evidence);
    const record = { bindingSha256: row.binding_sha256, evidence };
    if (
      this.definition.id(evidence) !== row.request_id ||
      sha256HexUtf8(jcsCanonicalize(record)) !== row.content_sha256
    )
      throw new CanvasPlanUnavailable('history_unavailable');
    return record;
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
      CREATE INDEX IF NOT EXISTS ${this.definition.index} ON ${this.table}
        (tenant_id,project_id,environment_id,binding_sha256,ordinal DESC)
    `);
  }

  async find(scope: WorkspaceGraphDraftScope, requestId: string): Promise<Stored<T> | null> {
    const result = await this.pool.query<Row>(
      `SELECT ${fields} FROM ${this.table} WHERE ${scoped} AND request_id=$4`,
      [...coordinates(scope), requestId]
    );
    return result.rows[0] ? this.decode(result.rows[0]) : null;
  }

  protected async insert(record: Stored<T>): Promise<Stored<T> | null> {
    const evidence = this.definition.parse(record.evidence);
    const { scope } = evidence;
    const requestId = this.definition.id(evidence);
    const digest = sha256HexUtf8(jcsCanonicalize(record));
    const result = await this.pool.query<Row>(
      `
      INSERT INTO ${this.table}(tenant_id,project_id,environment_id,${fields})
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT DO NOTHING RETURNING ${fields}
    `,
      [...coordinates(scope), requestId, record.bindingSha256, digest, evidence]
    );
    return result.rows[0] ? this.decode(result.rows[0]) : null;
  }

  protected async replace(previous: Stored<T>, next: T): Promise<void> {
    const evidence = this.definition.parse(next);
    const digest = sha256HexUtf8(jcsCanonicalize({ ...previous, evidence }));
    const prior = sha256HexUtf8(jcsCanonicalize(previous));
    const result = await this.pool.query(
      'UPDATE ' +
        this.table +
        ' SET evidence=$7,content_sha256=$8 WHERE ' +
        scoped +
        ' AND request_id=$4 AND binding_sha256=$5 AND content_sha256=$6',
      [
        ...coordinates(evidence.scope),
        this.definition.id(evidence),
        previous.bindingSha256,
        prior,
        evidence,
        digest,
      ]
    );
    if (result.rowCount !== 1) throw new CanvasPlanUnavailable('history_unavailable');
  }

  async list(
    scope: WorkspaceGraphDraftScope,
    bindingSha256: string
  ): Promise<readonly Stored<T>[]> {
    const result = await this.pool.query<Row>(
      `
      SELECT ${fields} FROM ${this.table} WHERE ${scoped} AND binding_sha256=$4
      ORDER BY ordinal DESC LIMIT $5
    `,
      [...coordinates(scope), bindingSha256, this.definition.limit]
    );
    return result.rows.map((row) => this.decode(row));
  }
}
