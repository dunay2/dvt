/** Compare real parser → canonical source compilation → SQL with an independent PostgreSQL oracle. */
import { createRequire } from 'node:module';

import {
  compileModelSqlSource,
  projectSubstraitToPostgresSql,
  type ModelSqlSourceContext,
} from '@dvt/postgres-projection';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { parsePostgresTransformSqlStructure } from '../../../src/application/services/postgresTransformSqlPolicy.js';

import {
  projectFilteredModelJoin,
  reopenRepeatedModelInputs,
} from './modelSqlPublishedInputs.fixtures.js';
import {
  createModelSqlSourceFixtures,
  modelSqlSourceCases,
  modelSqlSourceDatasets,
  seedModelSqlSourceFixtures,
} from './modelSqlSource.fixtures.js';
import { physicalRoundTrip } from './modelSqlSourceEquivalence.fixtures.js';
import { comparePostgresSql } from './oracle.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as {
  allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease>;
};
const adminUrl = process.env['DVT_PG_URL'];
const nestedDirectJoin = {
  sql: `SELECT q.market, q.order_id FROM (
    SELECT p.order_id, p.market FROM (
      SELECT c.country AS market, c.client_id AS k, o.order_id
      FROM physical.client c LEFT JOIN physical.orders o ON c.client_id = o.client_id
    ) p
  ) q`,
};

describe.skipIf(adminUrl === undefined)('Model SQL source native PostgreSQL equivalence', () => {
  let lease: Lease | undefined;
  let client: Client | undefined;
  let context: ModelSqlSourceContext;
  beforeAll(async () => {
    if (adminUrl === undefined)
      throw new Error('DVT_PG_URL is required for native Model SQL source proof.');
    lease = await allocateDisposablePostgresDatabase(adminUrl, 'model_sql_3944');
    client = new Client({ connectionString: lease.url, query_timeout: 3000 });
    await client.connect();
    context = await createModelSqlSourceFixtures(client);
  });
  afterAll(async () => {
    try {
      await client?.end();
    } finally {
      await lease?.dispose();
    }
  });

  describe.each(modelSqlSourceDatasets)('$name', (dataset) => {
    it.each([
      ...modelSqlSourceCases,
      nestedDirectJoin,
      { sql: 'WITH c AS (SELECT * FROM client) SELECT a.country FROM c a CROSS JOIN c b' },
    ])('$sql', async (scenario) => {
      await seedModelSqlSourceFixtures(client!, dataset);
      const projections = await physicalRoundTrip(context, scenario);
      const ordered = 'ordered' in scenario && scenario.ordered === true;
      for (const { sql } of projections) {
        expect(await comparePostgresSql(client!, scenario.sql, sql, ordered)).toEqual({
          equivalent: true,
          reason: 'equal',
          differences: 0,
        });
      }
    });
  });

  it('runs a one-row literal Model directly with the same PostgreSQL fields and values', async () => {
    const sql = `SELECT 2 AS borrador_hoja, 'texto' AS "Etiqueta visible", false AS activo`;
    const parsed = await parsePostgresTransformSqlStructure(sql);
    if (parsed.status !== 'valid') throw new Error('Expected valid literal Model SQL.');
    const { document } = compileModelSqlSource(parsed.ast, { inputs: [] });
    const projection = await projectSubstraitToPostgresSql(document);
    expect(projection.sql).toMatch(/^SELECT\s+2 AS borrador_hoja,/);
    expect(projection.sql).not.toContain('FROM');
    expect(await comparePostgresSql(client!, sql, projection.sql, false)).toEqual({
      equivalent: true,
      reason: 'equal',
      differences: 0,
    });
  });

  it('executes copied Model SQL over both filtered publications and keeps duplicate rows', async () => {
    await seedModelSqlSourceFixtures(client!, modelSqlSourceDatasets[1]);
    const { editable, execution, resumedProducers } = await projectFilteredModelJoin(context);
    expect(resumedProducers.sort()).toEqual(['clientes', 'pedidos']);
    expect(editable).toMatch(/\bclientes\b/i);
    expect(editable).toMatch(/\bpedidos\b/i);
    expect(editable).not.toContain('physical.');
    expect(editable.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect((await client!.query(execution)).rows).toEqual([
      { market: 'ES', amount: 1.5 },
      { market: 'ES', amount: 1.5 },
    ]);
  });

  it('joins nullable int4 customer keys at both signed limits in a current Model and its copied SQL', async () => {
    const sql =
      'SELECT l.customer_id FROM sales_lines l INNER JOIN customers r ON l.customer_id = r.customer_id';
    await client!.query(`
      INSERT INTO physical.sales_lines VALUES (-2147483648), (2147483647), (7), (7), (NULL), (-1);
      INSERT INTO physical.customers VALUES (-2147483648), (2147483647), (7), (7), (NULL), (1);
    `);
    const keys = context.inputs.filter((input) =>
      ['sales_lines', 'customers'].includes(input.sqlName)
    );
    expect(keys.map((input) => input.columns[0]?.type.kind.case)).toEqual(['i32', 'i32']);
    for (const projected of await physicalRoundTrip(context, { sql })) {
      expect(await comparePostgresSql(client!, sql, projected.sql, false)).toEqual({
        equivalent: true,
        reason: 'equal',
        differences: 0,
      });
      const { fields, rows } = await client!.query<{ customer_id: number }>(projected.sql);
      expect(fields[0]?.dataTypeID).toBe(23);
      expect(rows.map((row) => row.customer_id).sort((a, b) => a - b)).toEqual([
        -2147483648, 7, 7, 7, 7, 2147483647,
      ]);
    }
  });

  it.each([
    ['order_id = 5', [5, 5]],
    ['order_id = 0', [0]],
    ["order_date = DATE '2025-04-28'", [5, 6]],
    ["order_date = DATE '1969-12-31'", [-1]],
    ["order_date = DATE '2000-02-29'", [7]],
  ] as const)('compiles and reopens the typed filter %s', async (predicate, ids) => {
    const sql = `SELECT order_id FROM sales_lines WHERE ${predicate} ORDER BY order_id`;
    for (const projected of await physicalRoundTrip(context, { sql })) {
      expect(await comparePostgresSql(client!, sql, projected.sql, true)).toEqual({
        equivalent: true,
        reason: 'equal',
        differences: 0,
      });
      const { rows } = await client!.query<{ order_id: number }>(projected.sql);
      expect(rows.map((row) => row.order_id)).toEqual(ids);
    }
  });

  it.each([
    { keepPublishedName: false, titles: ['billing', 'shipping'] },
    { keepPublishedName: true, titles: ['billing', 'clientes_2'] },
  ])(
    'reopens both saved occurrences and rejects their ambiguous shared name: $titles',
    async ({ keepPublishedName, titles }) => {
      const reopened = await reopenRepeatedModelInputs(context, keepPublishedName);
      expect(reopened.titles).toEqual(titles);
      await expect(reopened.compile('SELECT country FROM clientes')).rejects.toMatchObject({
        code: 'ambiguous_reference',
      });
      const copied = await reopened.compile(reopened.editable);
      const authored = await reopened.compile(reopened.authored);
      const reads = (document: typeof copied): string[] =>
        document.sidecar.relations
          .filter(({ producerRef }) => producerRef != null)
          .map(({ relationId }) => relationId)
          .sort();
      expect(reads(copied)).toHaveLength(2);
      expect(reads(copied)).toEqual(reads(authored));
    }
  );

  it.each([
    'SELECT country FROM public.client',
    'WITH RECURSIVE c AS (SELECT * FROM client) SELECT * FROM c',
    'WITH c AS MATERIALIZED (SELECT * FROM client) SELECT * FROM c',
    'WITH c AS (SELECT * FROM client) SELECT a.country FROM c a CROSS JOIN c a',
    'SELECT DISTINCT country FROM client',
    'SELECT c.country FROM client c CROSS JOIN (SELECT upper(country) AS hidden FROM client) s',
    'SELECT c.country FROM client c JOIN orders o USING (client_id)',
    'SELECT country FROM client ORDER BY country FETCH FIRST 2 ROWS WITH TIES',
  ])('rejects a whole unsupported native statement: %s', async (sql) => {
    const parsed = await parsePostgresTransformSqlStructure(sql);
    if (parsed.status === 'valid')
      expect(() => compileModelSqlSource(parsed.ast, context)).toThrow();
    else expect(parsed.diagnostics.length).toBeGreaterThan(0);
  });

  it('compiles, projects and reopens LAG with ordered bigint values in each partition', async () => {
    await client!.query(`
      TRUNCATE physical.orders;
      INSERT INTO physical.orders VALUES
        ('east', 2250, 5), ('east', 7300, NULL), ('east', 9000, 7), ('west', 22, 8);
    `);
    const sql = `SELECT order_id, LAG(order_id) OVER w AS prior_id, LAG(amount) OVER w AS prior_amount
      FROM orders WINDOW w AS (PARTITION BY client_id ORDER BY order_id)
      ORDER BY client_id, order_id`;
    for (const projected of await physicalRoundTrip(context, { sql })) {
      const { fields, rows } = await client!.query(projected.sql);
      expect(fields.map(({ dataTypeID }) => dataTypeID)).toEqual([20, 20, 701]);
      expect(rows).toEqual([
        { order_id: '2250', prior_id: null, prior_amount: null },
        { order_id: '7300', prior_id: '2250', prior_amount: 5 },
        { order_id: '9000', prior_id: '7300', prior_amount: null },
        { order_id: '22', prior_id: null, prior_amount: null },
      ]);
    }
  });

  it('uses numeric for SUM(bigint), including overflow of int64 and all-NULL groups', async () => {
    await client!.query(`
      TRUNCATE physical.revenue;
      INSERT INTO physical.revenue VALUES
        (1, '2025-01-03', 9223372036854775807),
        (1, '2025-01-05', 9223372036854775807),
        (2, '2025-01-03', NULL);
    `);
    const sql =
      'SELECT customer_id, SUM(net_cents) AS neto_cent FROM revenue GROUP BY customer_id ORDER BY customer_id';
    for (const projected of await physicalRoundTrip(context, { sql })) {
      const { fields, rows } = await client!.query(projected.sql);
      expect(fields.map(({ dataTypeID }) => dataTypeID)).toEqual([23, 1700]);
      expect(rows).toEqual([
        { customer_id: 1, neto_cent: '18446744073709551614' },
        { customer_id: 2, neto_cent: null },
      ]);
    }
  });

  it('counts unique non-NULL aggregate inputs before and after the editable SQL round trip', async () => {
    await client!.query(`
      TRUNCATE physical.revenue;
      INSERT INTO physical.revenue VALUES
        (1, '01', 10), (1, '02', 10), (1, '03', 20), (1, '04', NULL),
        (2, '01', NULL), (2, '02', NULL), (3, '01', 5);
    `);
    const sql = `SELECT customer_id, COUNT(*) AS lineas, COUNT(DISTINCT net_cents) AS valores,
      COUNT(DISTINCT net_cents) FILTER (WHERE day_key <> '03') AS filtrados
      FROM revenue GROUP BY customer_id ORDER BY customer_id`;
    for (const { sql: projected } of await physicalRoundTrip(context, { sql })) {
      expect((await comparePostgresSql(client!, sql, projected, true)).equivalent).toBe(true);
      const { fields, rows } = await client!.query(projected);
      expect(fields.map(({ dataTypeID }) => dataTypeID)).toEqual([23, 20, 20, 20]);
      expect(rows).toEqual([
        { customer_id: 1, lineas: '4', valores: '2', filtrados: '1' },
        { customer_id: 2, lineas: '2', valores: '0', filtrados: '0' },
        { customer_id: 3, lineas: '1', valores: '1', filtrados: '1' },
      ]);
    }
  });

  it('filters grouped measurements without publishing the HAVING-only sum', async () => {
    await client!.query(`
      TRUNCATE physical.revenue;
      INSERT INTO physical.revenue VALUES
        (1, '01', 1), (1, '01', 2), (2, '01', NULL),
        (1, '02', -2), (2, '03', NULL), (2, '04', 1), (4, '04', 1);
    `);
    const sql = `SELECT day_key, SUM(customer_id) AS unidades,
      COUNT(DISTINCT customer_id) AS clientes
      FROM revenue GROUP BY day_key HAVING SUM(net_cents) > 0
      ORDER BY unidades DESC, day_key`;
    for (const { sql: projected } of await physicalRoundTrip(context, { sql })) {
      expect((await comparePostgresSql(client!, sql, projected, true)).equivalent).toBe(true);
      const { fields, rows } = await client!.query(projected);
      expect(fields.map(({ dataTypeID }) => dataTypeID)).toEqual([25, 20, 20]);
      expect(rows).toEqual([
        { day_key: '04', unidades: '6', clientes: '2' },
        { day_key: '01', unidades: '4', clientes: '2' },
      ]);
    }
  });

  it.each([
    ['2 PRECEDING', '3'],
    ['UNBOUNDED PRECEDING', '4'],
  ])('keeps a %s frame through UNION and a CTE', async (lowerBound, lastFrameSize) => {
    await client!.query(`
      TRUNCATE physical.revenue;
      INSERT INTO physical.revenue VALUES
        (1, '01', NULL), (1, '02', 9223372036854775807), (1, '03', 1), (1, '04', 2),
        (2, '01', NULL), (2, '02', 3);
    `);
    const sql = `WITH rolling AS (
      (SELECT customer_id, day_key,
        SUM(net_cents) OVER w AS moving_sum, COUNT(*) OVER w AS frame_rows
       FROM revenue WINDOW w AS (PARTITION BY customer_id ORDER BY day_key
         ROWS BETWEEN ${lowerBound} AND CURRENT ROW))
      UNION ALL
      (SELECT customer_id, day_key,
        SUM(net_cents) OVER w, COUNT(*) OVER w
       FROM revenue WINDOW w AS (PARTITION BY customer_id ORDER BY day_key
         ROWS BETWEEN 0 PRECEDING AND CURRENT ROW))
    ) SELECT * FROM rolling ORDER BY customer_id, day_key, frame_rows, moving_sum`;
    for (const { sql: projected } of await physicalRoundTrip(context, { sql })) {
      expect(await comparePostgresSql(client!, sql, projected, true)).toEqual({
        equivalent: true,
        reason: 'equal',
        differences: 0,
      });
      const { fields, rows } = await client!.query(projected);
      expect(fields.map(({ dataTypeID }) => dataTypeID)).toEqual([23, 25, 1700, 20]);
      expect(rows.map(({ moving_sum, frame_rows }) => [moving_sum, frame_rows])).toEqual([
        [null, '1'],
        [null, '1'],
        ['9223372036854775807', '1'],
        ['9223372036854775807', '2'],
        ['1', '1'],
        ['9223372036854775808', '3'],
        ['2', '1'],
        ['9223372036854775810', lastFrameSize],
        [null, '1'],
        [null, '1'],
        ['3', '1'],
        ['3', '2'],
      ]);
    }
  });

  it.each([
    'ROWS BETWEEN 2 PRECEDING AND CURRENT ROW EXCLUDE CURRENT ROW',
    'ROWS BETWEEN 2 PRECEDING AND 1 FOLLOWING',
    'ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING',
    'ROWS BETWEEN customer_id PRECEDING AND CURRENT ROW',
    'RANGE BETWEEN 2 PRECEDING AND CURRENT ROW',
    'GROUPS BETWEEN 2 PRECEDING AND CURRENT ROW',
  ])('rejects a frame outside the fixed ordered ROWS profile: %s', async (frame) => {
    const parsed = await parsePostgresTransformSqlStructure(
      `SELECT COUNT(*) OVER (ORDER BY customer_id ${frame}) FROM revenue`
    );
    expect(parsed.status).toBe('valid');
    if (parsed.status !== 'valid') throw new Error('Expected PostgreSQL syntax.');
    expect(() => compileModelSqlSource(parsed.ast, context)).toThrow();
  });

  it('keeps checked integer arithmetic, constants and duplicate versions through a window', async () => {
    const sql = `WITH versions AS (
        SELECT order_id AS id, order_id AS qty, 1 AS revision FROM sales_lines WHERE order_id IS NOT NULL
        UNION ALL
        SELECT order_id, order_id + 1, 0 FROM sales_lines WHERE order_id <= 5
      ), ranked AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY id ORDER BY revision DESC) AS rn
        FROM versions
      )
      SELECT id, qty, revision, rn FROM ranked ORDER BY id, rn`;
    for (const projected of await physicalRoundTrip(context, { sql })) {
      expect((await comparePostgresSql(client!, sql, projected.sql, true)).equivalent).toBe(true);
      const { fields, rowCount } = await client!.query(projected.sql);
      expect(fields.map((field) => field.dataTypeID)).toEqual([23, 23, 23, 20]);
      expect(rowCount).toBe(10);
    }
  });

  it('preserves fractional values through multiplication, grouped SUM, LAG and running SUM', async () => {
    await client!.query(`TRUNCATE physical.prices;
      INSERT INTO physical.prices VALUES (12.57, 0.43), (-8.12, 1.99), (NULL, 2.10)`);
    const sql = `WITH grouped AS (
      SELECT order_id, SUM((order_id * amount - total) * 100) AS neto
      FROM sales_lines CROSS JOIN prices WHERE order_id IS NOT NULL GROUP BY order_id
    ), control AS (
      SELECT *, LAG(neto) OVER (ORDER BY order_id) AS prior,
        SUM(neto) OVER (ORDER BY order_id ROWS UNBOUNDED PRECEDING) AS running FROM grouped
    )
    SELECT order_id, neto, prior, running FROM control ORDER BY order_id`;
    for (const projected of await physicalRoundTrip(context, { sql })) {
      expect((await comparePostgresSql(client!, sql, projected.sql, true)).equivalent).toBe(true);
      const { fields } = await client!.query(projected.sql);
      expect(fields.map((field) => field.dataTypeID)).toEqual([23, 1700, 1700, 1700]);
    }
  });

  it('compiles and reopens the monthly CTE, decimal sum, LAG and difference', async () => {
    await client!.query(`
      TRUNCATE physical.revenue;
      INSERT INTO physical.revenue VALUES
        (1, '2025-01-03', 20000), (1, '2025-01-08', 30000),
        (2, '2025-02-01', 40000), (2, '2025-03-01', 23450),
        (2, '2025-04-04', 44400);
    `);
    const sql = `WITH meses AS (
      SELECT substr(day_key, 1, 7) AS mes, SUM(net_cents) AS neto_cent
      FROM revenue GROUP BY substr(day_key, 1, 7)
    ), comparacion AS (
      SELECT mes, neto_cent, LAG(neto_cent) OVER (ORDER BY mes) AS previo_cent FROM meses
    )
    SELECT mes, neto_cent, previo_cent, neto_cent - previo_cent AS diferencia_cent
    FROM comparacion ORDER BY mes`;
    for (const projected of await physicalRoundTrip(context, { sql })) {
      const { fields, rows } = await client!.query(projected.sql);
      expect(fields.map(({ dataTypeID }) => dataTypeID)).toEqual([25, 1700, 1700, 1700]);
      expect(rows).toEqual([
        { mes: '2025-01', neto_cent: '50000', previo_cent: null, diferencia_cent: null },
        { mes: '2025-02', neto_cent: '40000', previo_cent: '50000', diferencia_cent: '-10000' },
        { mes: '2025-03', neto_cent: '23450', previo_cent: '40000', diferencia_cent: '-16550' },
        { mes: '2025-04', neto_cent: '44400', previo_cent: '23450', diferencia_cent: '20950' },
      ]);
    }
  });
});
