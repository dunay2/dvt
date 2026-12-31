/** Obtain PostgreSQL context and aggregate JOIN facts without sending data values to Raven. */
import {
  asSha256HexString,
  type PostgresExperimentSnapshot,
  type PostgresJoinDistribution,
} from '@dvt/contracts';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import type { PostgresJoinKey } from '@dvt/postgres-projection';
import type { Client } from 'pg';

import type { PreviewMeasurementInput } from '../../../application/ports/canvasPostgresExperiment.js';
import { comparePostgresSql } from '../comparePostgresSql.js';
import { quotePostgresIdentifier } from '../postgresAuthorizedSourceObject.js';

function hash(value: unknown): PostgresExperimentSnapshot['settingsSha256'] {
  return asSha256HexString(sha256HexUtf8(jcsCanonicalize(value)));
}

async function sourceIdentity(client: Client, key: PostgresJoinKey): Promise<unknown> {
  const result = await client.query(
    `SELECT c.oid, c.relkind, a.attnum, a.attname, a.atttypid, a.atttypmod, a.attcollation,
      a.attnotnull, a.attidentity, a.attgenerated
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON c.relnamespace=n.oid
    JOIN pg_catalog.pg_attribute a ON c.oid=a.attrelid
    WHERE n.nspname=$1 AND c.relname=$2 AND a.attnum>0 AND NOT a.attisdropped
      AND c.relkind IN ('r','m') AND NOT c.relhassubclass AND NOT c.relrowsecurity
      AND has_table_privilege(c.oid,'SELECT')
    ORDER BY a.attnum`,
    [key.schema, key.table]
  );
  if (!result.rows.length) throw new Error('Unsupported measurement source.');
  return result.rows;
}

async function distribution(
  client: Client,
  key: PostgresJoinKey
): Promise<PostgresJoinDistribution> {
  const relation = [key.schema, key.table].map(quotePostgresIdentifier).join('.');
  const column = quotePostgresIdentifier(key.column);
  const result = await client.query<PostgresJoinDistribution>(`
    WITH frequencies AS (SELECT ${column} AS k,count(*) AS n FROM ${relation} GROUP BY 1)
    SELECT coalesce(sum(n),0)::float8 AS rows, count(k)::float8 AS "distinctKeys",
      coalesce(sum(n) FILTER (WHERE k IS NULL),0)::float8 AS nulls,
      coalesce(max(n) FILTER (WHERE k IS NOT NULL),0)::float8 AS "maxFrequency",
      count(k) FILTER (WHERE n>1)::float8 AS "duplicateKeys" FROM frequencies`);
  return result.rows[0]!;
}

async function environment(
  client: Client
): Promise<Pick<PostgresExperimentSnapshot, 'version' | 'settingsSha256' | 'snapshotSha256'>> {
  const server = await client.query<{
    version: string;
    snapshot: string;
    database: string;
    role: string;
  }>(
    "SELECT current_setting('server_version_num') AS version, pg_current_snapshot()::text AS snapshot, current_database() AS database, current_user AS role"
  );
  const { version, snapshot, database, role } = server.rows[0]!;
  const settings = await client.query(
    `SELECT name,setting FROM pg_catalog.pg_settings
       WHERE category LIKE 'Query Tuning%' OR name IN ('jit','work_mem','max_parallel_workers_per_gather',
       'TimeZone','DateStyle','statement_timeout','search_path','transaction_isolation')
       ORDER BY name`
  );
  return {
    version,
    settingsSha256: hash([database, role, settings.rows]),
    snapshotSha256: hash(snapshot),
  };
}

export async function inspectSnapshot(
  client: Client,
  input: PreviewMeasurementInput,
  requireTime: (statements: number) => void
): Promise<PostgresExperimentSnapshot> {
  const {
    keys,
    variants: { A, B },
    ordered,
  } = input;
  requireTime(4);
  const facts = await environment(client);
  const sourcesSha256 = hash([
    await sourceIdentity(client, keys[0]),
    await sourceIdentity(client, keys[1]),
  ]);
  requireTime(3);
  const left = await distribution(client, keys[0]);
  const right = await distribution(client, keys[1]);
  const count = await client.query<{ n: number }>(
    'SELECT count(*)::float8 AS n FROM (' + A.sql.trim().replace(/;$/, '') + ') AS dvt_cardinality'
  );
  requireTime(ordered ? 4 : 3);
  const comparison = await comparePostgresSql(client, A.sql, B.sql, ordered);
  return {
    ...facts,
    sourcesSha256,
    left,
    right,
    outputRows: count.rows[0]!.n,
    orderChecked: ordered,
    equivalence: comparison.reason,
  };
}
