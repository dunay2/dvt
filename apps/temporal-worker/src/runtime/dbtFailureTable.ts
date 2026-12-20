/** Read a bounded set of supported fields while the exact dbt audit table is locked against replacement. */
import {
  createObservedPostgresPool,
  PostgresCredentialBindingResolver,
} from '@dvt/adapter-postgres';
import {
  DBT_SAMPLE_MARKER,
  DBT_SAMPLE_MAX_ROWS,
  DbtAuditIdentifierSchema,
  DbtSampleColumnsSchema,
  DbtTestFailureSampleSchema,
  type DbtTestFailureSample,
} from '@dvt/contracts';
import type { DbtFailureSampleRequest, DbtFailureSampleSource } from '@dvt/temporal-dbt-plugin';
import type { PoolClient } from 'pg';

const supportedTypes = new Set(['int2', 'int4', 'int8', 'numeric', 'bool', 'date']);
function quote(name: string): string {
  return '"' + DbtAuditIdentifierSchema.parse(name) + '"';
}

async function checkedProjection(
  client: PoolClient,
  request: DbtFailureSampleRequest
): Promise<string> {
  const columns = DbtSampleColumnsSchema.parse(request.columns);
  const { rows } = await client.query<{ name: string; type: string }>(
    `
 SELECT a.attname AS name, t.typname AS type
 FROM pg_catalog.pg_class c
 JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid
 JOIN pg_catalog.pg_type t ON t.oid=a.atttypid
 WHERE n.nspname=$1 AND c.relname=$2 AND c.relkind='r'
 AND current_database()=$3 AND t.typnamespace='pg_catalog'::regnamespace
 AND a.attnum>0 AND NOT a.attisdropped AND a.attname=ANY($4::text[])
 `,
    [request.schema, request.relation, request.database, [...columns, DBT_SAMPLE_MARKER]]
  );
  const types = new Map(rows.map((row) => [row.name, row.type]));
  if (!['text', 'varchar', 'uuid'].includes(types.get(DBT_SAMPLE_MARKER) ?? ''))
    throw new Error('Unverified dbt invocation');
  return columns
    .map((column) => {
      const type = types.get(column);
      if (!type || !supportedTypes.has(type)) throw new Error('Unsupported dbt failure field');
      const field = quote(column);
      return type === 'bool' ? field : 'left(' + field + '::text,129)';
    })
    .join(', ');
}

async function sampleTable(
  client: PoolClient,
  request: DbtFailureSampleRequest
): Promise<DbtTestFailureSample> {
  if (!request.schema.endsWith('_dbt_test__audit')) throw new Error('Unexpected dbt audit schema');
  const relation = quote(request.schema) + '.' + quote(request.relation);
  await client.query('BEGIN READ ONLY');
  await client.query('SET LOCAL search_path TO pg_catalog');
  await client.query("SET LOCAL DateStyle TO 'ISO, YMD'");
  await client.query('LOCK TABLE ONLY ' + relation + ' IN ACCESS SHARE MODE');
  const projection = await checkedProjection(client, request);
  const { rows } = await client.query<unknown[]>({
    text:
      'SELECT ' +
      projection +
      ' FROM ONLY ' +
      relation +
      ' WHERE "' +
      DBT_SAMPLE_MARKER +
      '"::text=$1 LIMIT $2',
    values: [request.invocationId, DBT_SAMPLE_MAX_ROWS + 1],
    rowMode: 'array',
  });
  return DbtTestFailureSampleSchema.parse({
    invocationId: request.invocationId,
    columns: request.columns,
    rows: rows.slice(0, DBT_SAMPLE_MAX_ROWS),
    truncated: rows.length > DBT_SAMPLE_MAX_ROWS,
  });
}

export async function readDbtFailureTable(
  bindings: string | undefined,
  source: DbtFailureSampleSource
): Promise<DbtTestFailureSample> {
  const resolver = new PostgresCredentialBindingResolver(bindings);
  const connectionString = await resolver.resolveCredential(source.credentialRef);
  if (!connectionString) throw new Error('Missing PostgreSQL binding');
  const pool = createObservedPostgresPool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 3000,
    statement_timeout: 2000,
    query_timeout: 3000,
  });
  try {
    const client = await pool.connect();
    try {
      return await sampleTable(client, source.request);
    } finally {
      // A dedicated connection is never returned with an open transaction.
      client.release(true);
    }
  } finally {
    await pool.end();
  }
}
