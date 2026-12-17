/** Persist the request-to-execution binding before StartRun can dispatch. */
import { escapeIdentifier, type Pool } from 'pg';

import type {
  StartRunRequestIdentity,
  StartRunRequestIdentityStore,
} from '../../application/ports/startRunRequestIdentity.js';

export class PostgresStartRunRequestIdentityStore implements StartRunRequestIdentityStore {
  private readonly table: string;

  constructor(
    private readonly pool: Pool,
    schema: string
  ) {
    this.table = `${escapeIdentifier(schema)}.start_run_request_identity`;
  }

  async migrate(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS ${this.table} (
        key_hash TEXT PRIMARY KEY,
        request_hash TEXT NOT NULL,
        run_id TEXT NOT NULL UNIQUE
      )
    `);
  }

  async bind({ keyHash, requestHash, proposedRunId }: StartRunRequestIdentity) {
    await this.pool.query(
      `INSERT INTO ${this.table} (key_hash, request_hash, run_id)
       VALUES ($1, $2, $3) ON CONFLICT (key_hash) DO NOTHING`,
      [keyHash, requestHash, proposedRunId]
    );
    // A separate statement observes the winner even when the INSERT waited for a concurrent writer.
    const { rows } = await this.pool.query<{ run_id: string }>(
      `SELECT run_id FROM ${this.table} WHERE key_hash = $1 AND request_hash = $2`,
      [keyHash, requestHash]
    );
    return rows[0]?.run_id ?? null;
  }
}
