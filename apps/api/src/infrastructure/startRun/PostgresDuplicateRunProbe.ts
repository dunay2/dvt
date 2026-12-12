import { setTenantContextSql } from '@dvt/adapter-postgres';
import type { Pool, PoolClient } from 'pg';

import type {
  DuplicateRunProbe,
  DuplicateRunProbeResult,
  DuplicateRunMatch,
} from '../../application/ports/DuplicateRunProbe.js';
import { withPoolTransaction } from '../../db/withPoolTransaction.js';

interface DuplicateMatchRow {
  kind: DuplicateRunMatch['kind'];
  run_id: string;
}

function quoteIdentifier(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

export class PostgresDuplicateRunProbe implements DuplicateRunProbe {
  public constructor(
    private readonly deps: {
      readonly pool: Pool;
      readonly schema: string;
      readonly queryTimeoutMs?: number;
    }
  ) {}

  public async findExisting(tenantId: string, runId: string): Promise<DuplicateRunProbeResult> {
    return withPoolTransaction(this.deps.pool, async (client) => {
      await client.query(setTenantContextSql(), [tenantId]);
      return this.readReceiptState(client, tenantId, runId);
    });
  }

  private async readReceiptState(
    client: PoolClient,
    tenantId: string,
    runId: string
  ): Promise<DuplicateRunProbeResult> {
    const result = await client.query<DuplicateMatchRow>({
      text: `
        WITH persisted_run AS (
          SELECT 'found_run'::text AS kind, run_id, 1 AS priority
          FROM ${quoteIdentifier(this.deps.schema)}.run_metadata
          WHERE tenant_id = $1
            AND run_id = $2
          LIMIT 1
        ),
        known_intent AS (
          SELECT CASE WHEN status = 'EXPIRED' THEN 'expired_intent' ELSE 'found_intent' END AS kind,
                 run_id, CASE WHEN status = 'EXPIRED' THEN 3 ELSE 2 END AS priority
          FROM ${quoteIdentifier(this.deps.schema)}.start_run_intents
          WHERE tenant_id = $1
            AND run_id = $2
            AND status IN ('PENDING', 'DISPATCHED', 'EXPIRED')
          ORDER BY priority
          LIMIT 1
        )
        SELECT kind, run_id
        FROM (
          SELECT * FROM persisted_run
          UNION ALL
          SELECT * FROM known_intent
        ) matches
        ORDER BY priority ASC
        LIMIT 1
      `,
      values: [tenantId, runId],
      ...(this.deps.queryTimeoutMs && this.deps.queryTimeoutMs > 0
        ? { signal: globalThis.AbortSignal.timeout(this.deps.queryTimeoutMs) }
        : {}),
    });

    const row = result.rows[0];
    if (!row) {
      return { kind: 'not_found' };
    }

    return { kind: row.kind, runId: row.run_id };
  }
}
