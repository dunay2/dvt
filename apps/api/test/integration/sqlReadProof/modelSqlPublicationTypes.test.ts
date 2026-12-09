import type { ConnectedSourceRef } from '@dvt/contracts';
import {
  projectDvtPostgresOutputSchemaV1,
  projectSubstraitProducerGraph,
  resolvePostgresFieldType,
  projectSubstraitToPostgresSql,
  type ModelSqlSourceContext,
} from '@dvt/postgres-projection';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { compileModelSource } from './modelSqlSourceEquivalence.fixtures.js';
import { comparePostgresSql } from './oracle.js';

const sourceRef: ConnectedSourceRef = {
  schemaVersion: 'connected-source-ref.v1',
  sourceObjectId: 'relation/proof/pg_temp/type_input',
  connectionRef: {
    schemaVersion: 'connection-ref.v1',
    connectionId: 'type-proof',
    provider: 'postgres',
  },
};

type ColumnDescriptor = { name: string; postgresType: string; nullable: boolean };

async function descriptors(client: Client, relation: string): Promise<ColumnDescriptor[]> {
  const result = await client.query<ColumnDescriptor>(
    `SELECT attname AS name, format_type(atttypid, atttypmod) AS "postgresType",
            NOT attnotnull AS nullable
     FROM pg_catalog.pg_attribute
     WHERE attrelid = to_regclass($1) AND attnum > 0 AND NOT attisdropped ORDER BY attnum`,
    [`pg_temp.${relation}`]
  );
  return result.rows;
}

async function createInputs(client: Client): Promise<ModelSqlSourceContext> {
  await client.query(`CREATE TEMP TABLE type_input (
        row_id integer, day date, amount numeric(10,2), code char(2), short_name varchar(80),
        label varchar, local_at timestamp(0), moment timestamp(4) with time zone,
        exact_at timestamp(6) with time zone, id uuid, flags bytea, rank smallint, rate real, eligible boolean, total bigint, factor double precision
      )`);
  await client.query(`INSERT INTO type_input VALUES
        (-2147483648, '2000-02-29', -99999999.99, 'X', 'é', 'text',
         '2026-01-03', '2026-01-03 12:00:00.1234+01', '2026-04-04 11:11:11.654321Z',
         '12345678-4321-1234-3210-abcdef012345', decode('00ff', 'hex'), -32768, 0.125, true, '-9223372036854775808', 3.25)`);
  await client.query('INSERT INTO type_input SELECT * FROM type_input');
  await client.query(`INSERT INTO type_input VALUES
        (2147483647, '2025-01-01', 99999999.99, 'Y', 'a', 'other',
         '1999-12-31', '1999-12-31 00:00:00.0001Z', '2000-01-01 01:01:01.000001Z',
         '00000000-0000-0000-0000-000000000001', decode('ff01', 'hex'), 32767, -1.5, false, '9223372036854775807', -4.25)`);
  await client.query('INSERT INTO type_input DEFAULT VALUES');
  const columns = (await descriptors(client, 'type_input')).map(
    ({ name, postgresType, nullable }) => ({
      id: name,
      name,
      type: resolvePostgresFieldType(postgresType, nullable),
    })
  );
  return {
    inputs: [
      {
        nodeId: 'source',
        sqlName: 'type_input',
        columns,
        source: { names: ['pg_temp', 'type_input'], sourceRef },
      },
    ],
  };
}

const fieldNames = [
  'row_id',
  'day',
  'amount',
  'code',
  'short_name',
  'label',
  'local_at',
  'moment',
  'exact_at',
  'id',
  'flags',
  'rank',
  'rate',
  'eligible',
  'total',
  'factor',
] as const;

describe.skipIf(!process.env['DVT_PG_URL'])('Current Model SQL types on PostgreSQL', () => {
  let client: Client;
  let context: ModelSqlSourceContext;

  beforeAll(async () => {
    client = new Client({ connectionString: process.env['DVT_PG_URL'] });
    await client.connect();
    context = await createInputs(client);
  });
  afterAll(async () => {
    await client?.end();
  });

  it.each(fieldNames)('filters, projects and sorts %s using the native type', async (name) => {
    const sql = `SELECT ${name} FROM type_input WHERE ${name} IS NULL OR ${name} = ${name} ORDER BY ${name} DESC NULLS LAST`;
    const model = await compileModelSource(sql, context);
    const projected = await projectSubstraitToPostgresSql(model);
    expect(await comparePostgresSql(client, sql, projected.sql, true)).toEqual({
      equivalent: true,
      reason: 'equal',
      differences: 0,
    });
  });

  it('stores the planned types, exact values, duplicates and nulls through native CTAS', async () => {
    const document = await compileModelSource('SELECT * FROM type_input', context);
    const { projection, sql } = await projectSubstraitProducerGraph({
      targetId: 'model',
      documents: new Map([['model', document]]),
      sources: new Map([['source', sourceRef]]),
      edges: [{ sourceId: 'source', targetId: 'model' }],
      materializeOutput: true,
    });
    await client.query(`CREATE TEMP TABLE type_output AS ${sql}`);
    const catalog = await descriptors(client, 'type_output');
    expect(catalog.map(({ postgresType }) => postgresType)).toEqual([
      'integer',
      'date',
      'numeric(10,2)',
      'character(2)',
      'character varying(80)',
      'text',
      'timestamp(0) without time zone',
      'timestamp(4) with time zone',
      'timestamp with time zone',
      'uuid',
      'bytea',
      'smallint',
      'real',
      'boolean',
      'bigint',
      'double precision',
    ]);
    const physical = projectDvtPostgresOutputSchemaV1(projection.outputs);
    expect(
      physical?.columns.map(({ name, postgresType, nullable }) => ({
        name,
        postgresType,
        nullable,
      }))
    ).toEqual(catalog);
    const differences = await client.query(`
        (TABLE type_input EXCEPT ALL TABLE type_output)
        UNION ALL (TABLE type_output EXCEPT ALL TABLE type_input)`);
    expect(differences.rows).toEqual([]);
  });
});
