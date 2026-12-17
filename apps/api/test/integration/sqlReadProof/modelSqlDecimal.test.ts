/** Prove exact decimal bounds and NULL semantics of executable and reopened Model SQL. */
import { createRequire } from 'node:module';

import { resolvePostgresFieldType, type ModelSqlSourceContext } from '@dvt/postgres-projection';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { physicalRoundTrip } from './modelSqlSourceEquivalence.fixtures.js';
import { comparePostgresSql } from './oracle.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as { allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease> };
const adminUrl = process.env['DVT_PG_URL'];
const maxDecimal = '9'.repeat(38);
const context: ModelSqlSourceContext = {
  inputs: [
    {
      nodeId: 'decimal-inputs',
      sqlName: 'decimal_inputs',
      columns: [
        { id: 'id', name: 'id', type: resolvePostgresFieldType('integer', false) },
        { id: 'amount', name: 'amount', type: resolvePostgresFieldType('numeric(19,0)', false) },
        { id: 'lhs', name: 'lhs', type: resolvePostgresFieldType('numeric(38,0)', true) },
        { id: 'rhs', name: 'rhs', type: resolvePostgresFieldType('numeric(38,0)', true) },
      ],
      source: {
        names: ['physical', 'decimal_inputs'],
        sourceRef: {
          schemaVersion: 'connected-source-ref.v1',
          connectionRef: {
            schemaVersion: 'connection-ref.v1',
            connectionId: 'source-oracle',
            provider: 'postgres',
          },
          sourceObjectId: 'relation/proof/physical/decimal_inputs',
        },
      },
    },
  ],
};

describe.skipIf(adminUrl === undefined)('Native Model SQL decimal semantics', () => {
  let lease: Lease | undefined;
  let client: Client | undefined;

  beforeAll(async () => {
    lease = await allocateDisposablePostgresDatabase(adminUrl!, 'model_sql_4156');
    client = new Client({ connectionString: lease.url, query_timeout: 3000 });
    await client.connect();
    await client.query(`
      CREATE SCHEMA physical;
      CREATE TABLE physical.decimal_inputs (
        id integer NOT NULL, amount numeric(19,0) NOT NULL, lhs numeric(38,0), rhs numeric(38,0)
      );
      INSERT INTO physical.decimal_inputs VALUES
        (1, 9223372036854775808, ${maxDecimal}, 0), (2, 5, NULL, 1), (3, 10, ${maxDecimal}, -1);
    `);
  });

  afterAll(async () => {
    try {
      await client?.end();
    } finally {
      await lease?.dispose();
    }
  });

  it('sums CASE over a required decimal with omitted and explicit ELSE NULL', async () => {
    const sql = `SELECT id, SUM(CASE WHEN id = 1 THEN amount END) AS omitted,
      SUM(CASE WHEN id = 1 THEN amount ELSE NULL END) AS explicit_null
      FROM physical.decimal_inputs GROUP BY id ORDER BY id`;
    for (const projection of await physicalRoundTrip(context, { sql })) {
      expect(await comparePostgresSql(client!, sql, projection.sql, true)).toEqual({
        equivalent: true,
        reason: 'equal',
        differences: 0,
      });
    }
  });

  it('retains the exact decimal subtraction boundary, null and PostgreSQL result metadata', async () => {
    const sql = `SELECT id, lhs - rhs AS difference FROM physical.decimal_inputs
      WHERE id < 3 ORDER BY id`;
    for (const projection of await physicalRoundTrip(context, { sql })) {
      expect(await comparePostgresSql(client!, sql, projection.sql, true)).toEqual({
        equivalent: true,
        reason: 'equal',
        differences: 0,
      });
    }
  });

  it.each([
    ['subtraction', 'lhs - rhs AS result', 'WHERE id = 3'],
    ['window sum', 'SUM(lhs) OVER (ORDER BY id ROWS UNBOUNDED PRECEDING) AS result', ''],
  ])('rejects a decimal38 overflow in %s', async (_operation, expression, filter) => {
    const sql = `SELECT ${expression} FROM physical.decimal_inputs ${filter} ORDER BY id`;
    for (const projection of await physicalRoundTrip(context, { sql })) {
      await expect(client!.query(projection.sql)).rejects.toMatchObject({ code: '22003' });
    }
  });
});
