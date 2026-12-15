/** One immutable row per accepted revision, including the identity of its author and request. */
import {
  EntityRevisionSchema,
  type AcceptEntityIdentity,
  type EntityRevision,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import type { Pool } from 'pg';

import type { IEntityModelStore } from '../../application/ports/entityModel.js';

function coordinates(scope: WorkspaceGraphDraftScope): string[] {
  return [scope.tenantId, scope.projectId, scope.environmentId];
}

const scoped = 'tenant_id = $1 AND project_id = $2 AND environment_id = $3';
const fields = 'definition, revision, owner, author, updated_at AS "updatedAt"';

type Row = Omit<EntityRevision, 'updatedAt'> & { updatedAt: Date };

function receipt(row: Row): EntityRevision {
  return EntityRevisionSchema.parse({ ...row, updatedAt: row.updatedAt.toISOString() });
}

export class PostgresEntityModelStore implements IEntityModelStore {
  private readonly table: string;
  private readonly schema: string;

  public constructor(
    private readonly pool: Pool,
    schema: string
  ) {
    this.schema = '"' + schema.replaceAll('"', '""') + '"';
    this.table = this.schema + '.entity_model_revisions';
  }

  public async migrate(): Promise<void> {
    await this.pool.query('CREATE SCHEMA IF NOT EXISTS ' + this.schema);
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS ${this.table} (
        tenant_id TEXT NOT NULL, project_id TEXT NOT NULL, environment_id TEXT NOT NULL,
        entity_id UUID NOT NULL, revision INTEGER NOT NULL CHECK (revision > 0),
        intent_id UUID NOT NULL, request_hash TEXT NOT NULL,
        definition JSONB NOT NULL, owner TEXT NOT NULL, author TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (tenant_id, project_id, environment_id, entity_id, revision),
        UNIQUE (tenant_id, project_id, environment_id, intent_id)
      )
    `);
  }

  public async list(scope: WorkspaceGraphDraftScope): Promise<EntityRevision[]> {
    const result = await this.pool.query<Row>(
      `
      SELECT DISTINCT ON (entity_id) ${fields}
      FROM ${this.table} WHERE ${scoped}
      ORDER BY entity_id, revision DESC
    `,
      coordinates(scope)
    );
    return result.rows.map(receipt);
  }

  public async accept(
    scope: WorkspaceGraphDraftScope,
    author: string,
    command: AcceptEntityIdentity,
    verifiedSourceRevision?: string
  ): Promise<EntityRevision | null> {
    const hash = sha256HexUtf8(jcsCanonicalize({ author, command }));
    const attempt = [...coordinates(scope), command.intentId, hash];
    const { definition, expectedRevision } = command;
    const source = this.sourceGuard(command, verifiedSourceRevision);
    // The unique successor of revision N wins even when two editors race.
    const result = await this.pool.query<Row>(
      `
      WITH prior AS (
        SELECT owner FROM ${this.table}
        WHERE ${scoped} AND entity_id = $6 AND revision = $7
      )
      INSERT INTO ${this.table}
        (tenant_id, project_id, environment_id, intent_id, request_hash, entity_id,
         revision, definition, owner, author)
      SELECT $1, $2, $3, $4, $5, $6, $7::integer + 1, $8, COALESCE((SELECT owner FROM prior), $9), $9
      WHERE ($7 = 0 OR EXISTS (SELECT 1 FROM prior)) AND ${source.sql}
      ON CONFLICT DO NOTHING RETURNING ${fields}
    `,
      [...attempt, definition.id, expectedRevision, definition, author, ...source.values]
    );
    if (result.rows[0]) return receipt(result.rows[0]);

    // Read after any competing INSERT commits, even if the caller lost the original response.
    const replay = await this.pool.query<Row>(
      `
      SELECT ${fields} FROM ${this.table}
      WHERE ${scoped} AND intent_id = $4 AND request_hash = $5
    `,
      attempt
    );
    return replay.rows[0] ? receipt(replay.rows[0]) : null;
  }

  private sourceGuard(command: AcceptEntityIdentity, revision?: string) {
    if (!command.definition.source) return { sql: 'TRUE', values: [] };
    if (!revision) return { sql: 'FALSE', values: [] };
    return {
      sql: `EXISTS (SELECT 1 FROM ${this.schema}.workspace_graph_drafts
        WHERE ${scoped} AND revision = $10 FOR SHARE)`,
      values: [revision],
    };
  }
}
