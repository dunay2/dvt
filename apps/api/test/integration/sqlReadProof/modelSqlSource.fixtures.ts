/** Native source fixtures supply logical views independently of canonical SQL rendering. */
import type { ModelSqlSourceContext } from '@dvt/postgres-projection';
import { resolvePostgresFieldType } from '@dvt/postgres-projection';
import type { Client } from 'pg';

import { modelSqlAnalyticsCases } from './modelSqlSource.analytics.js';
import { lateralCases } from './modelSqlSource.lateral.js';

export async function createModelSqlSourceFixtures(client: Client): Promise<ModelSqlSourceContext> {
  await client.query(`
    CREATE SCHEMA physical;
    CREATE SCHEMA logical;
    CREATE TABLE physical.client (client_id text NOT NULL, country text, "Display Name" text);
    CREATE TABLE physical.orders (client_id text NOT NULL, order_id bigint NOT NULL, amount double precision);
    CREATE TABLE physical.prices (amount numeric(10,2), total numeric(12,2));
    CREATE TABLE physical.sales_lines (customer_id integer, order_id integer, order_date date);
    INSERT INTO physical.sales_lines (order_id, order_date)
    VALUES (5, DATE '2025-04-28'), (6, DATE '2025-04-28'), (5, NULL),
           (0, DATE '1970-01-01'), (-1, DATE '1969-12-31'), (7, DATE '2000-02-29');
    CREATE TABLE physical.customers (customer_id int4);
    CREATE TABLE physical.revenue (customer_id int4, day_key text, net_cents bigint);
    CREATE VIEW logical.client AS SELECT * FROM physical.client;
    CREATE VIEW logical."ClientModels" AS SELECT * FROM physical.client;
    CREATE VIEW logical.orders AS SELECT * FROM physical.orders;
    CREATE VIEW logical.prices AS SELECT * FROM physical.prices;
    CREATE VIEW logical.sales_lines AS SELECT * FROM physical.sales_lines;
    CREATE VIEW logical.customers AS SELECT * FROM physical.customers;
    CREATE VIEW logical.revenue AS SELECT * FROM physical.revenue;
    SET search_path = logical, pg_catalog;
  `);
  const catalog = await client.query<{
    table_name: string;
    column_name: string;
    data_type: string;
    nullable: boolean;
  }>(`
    SELECT c.relname AS table_name, a.attname AS column_name,
           pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
           NOT a.attnotnull AS nullable
    FROM pg_catalog.pg_attribute a
    JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'physical' AND a.attnum > 0 AND NOT a.attisdropped
    ORDER BY c.relname, a.attnum
  `);
  if (catalog.rows.length !== 15)
    throw new Error('Native SQL source fixture metadata is incomplete.');
  return {
    inputs: ['client', 'orders', 'prices', 'sales_lines', 'customers', 'revenue'].map((table) => ({
      nodeId: table + '-model',
      sqlName: table,
      columns: catalog.rows
        .filter((column) => column.table_name === table)
        .map((column) => ({
          id: column.column_name,
          name: column.column_name,
          type: resolvePostgresFieldType(column.data_type, column.nullable),
        })),
      source: {
        names: ['physical', table],
        sourceRef: {
          schemaVersion: 'connected-source-ref.v1' as const,
          connectionRef: {
            schemaVersion: 'connection-ref.v1' as const,
            connectionId: 'source-oracle',
            provider: 'postgres',
          },
          sourceObjectId: 'relation/proof/physical/' + table,
        },
      },
    })),
  };
}

export const modelSqlSourceDatasets = [
  {
    name: 'empty',
    client: [] as readonly (readonly unknown[])[],
    orders: [] as readonly (readonly unknown[])[],
    revenue: [] as readonly (readonly unknown[])[],
    prices: [] as readonly (readonly unknown[])[],
  },
  {
    name: 'duplicates NULL and native values',
    client: [
      ['a', 'ES', 'José'],
      ['a', 'ES', 'José'],
      ['b', null, ''],
      ['c', 'GB', null],
      ['d', 'ES', "quote'name"],
      ['e', '', ''],
    ],
    orders: [
      ['a', '1', 1.5],
      ['a', '2', null],
      ['b', '3', -0],
      ['x', '9007199254740993', 42.25],
    ],
    revenue: [
      [1, '2025-01-03', '9223372036854775807'],
      [1, '2025-01-03', '9223372036854775807'],
      [2, '2025-02-13', null],
      [3, '2025-03-01', '-9223372036854775808'],
      [4, '2025-04-04', '0'],
      [5, '2025-05-01', '9223372036854775807'],
      [5, '2025-05-02', '9223372036854775806'],
      [6, '2025-06-01', '0'],
      [6, '2025-06-02', '0'],
      [6, '2025-06-03', '-1'],
      [7, '2025-07-01', '10049999'],
      [7, '2025-07-02', '10050000'],
      [7, '2025-07-03', '10050001'],
      [7, '2025-07-04', '-10049999'],
      [7, '2025-07-05', '-10050000'],
      [7, '2025-07-06', '-10050001'],
      [7, '2025-07-07', '1000000000'],
      [8, '2025-08-01', '10'],
      [8, '2025-08-02', '-10'],
    ],
    prices: [
      ['99999999.99', '99999999.99'],
      ['-99999999.99', '-99999999.99'],
      ['0.01', '1000000000.00'],
      ['0.01', null],
      [null, '0.01'],
    ],
  },
] as const;

export async function seedModelSqlSourceFixtures(
  client: Client,
  dataset: (typeof modelSqlSourceDatasets)[number]
): Promise<void> {
  await client.query(
    'TRUNCATE physical.client, physical.orders, physical.prices, physical.revenue'
  );
  for (const row of dataset.revenue)
    await client.query('INSERT INTO physical.revenue VALUES ($1,$2,$3)', [...row]);
  for (const row of dataset.client)
    await client.query('INSERT INTO physical.client VALUES ($1,$2,$3)', [...row]);
  for (const row of dataset.orders)
    await client.query('INSERT INTO physical.orders VALUES ($1,$2,$3)', [...row]);
  for (const row of dataset.prices)
    await client.query('INSERT INTO physical.prices VALUES ($1,$2)', [...row]);
}

export const modelSqlSourceCases = [
  ...modelSqlAnalyticsCases,
  ...lateralCases,
  {
    sql: `SELECT substr(day_key, 1, 7) AS mes, customer_id,
      CASE WHEN substr(day_key, 1, 7) = '2025-01' AND customer_id = 1 THEN 54300
           ELSE SUM(net_cents) END AS total
      FROM revenue
      GROUP BY substr(day_key, 1, 7), customer_id
      HAVING count(*) > 0 ORDER BY mes, customer_id`,
    ordered: true,
  },
  {
    sql: `SELECT customer_id,
      SUM(CASE WHEN customer_id = 4 THEN net_cents + 16150 ELSE net_cents END) AS total,
      SUM(CASE WHEN customer_id = 4 THEN 16150 + net_cents ELSE NULL END) AS adjusted
      FROM revenue GROUP BY customer_id ORDER BY customer_id`,
    ordered: true,
  },
  {
    sql: `SELECT CASE WHEN count(*) > 0 THEN SUM(net_cents) ELSE 0 END AS total
      FROM revenue HAVING COUNT(*) > 0`,
  },
  {
    sql: `SELECT c.country, GROUPING(c.country) AS es_total, SUM(o.order_id) AS neto_cent
      FROM orders AS o JOIN client AS c ON c.client_id = o.client_id
      GROUP BY GROUPING SETS ((c.country), ())
      ORDER BY es_total, c.country`,
    ordered: true,
  },
  {
    sql: `SELECT country, COUNT(*) AS n FROM client
      GROUP BY GROUPING SETS ((), (country)) ORDER BY n, country`,
    ordered: true,
  },
  {
    sql: `SELECT client_id, GROUPING(client_id) FROM orders
      GROUP BY GROUPING SETS ((client_id), ()) HAVING COUNT(*) > 1
      ORDER BY 2, client_id`,
    ordered: true,
  },
  {
    sql: `SELECT client_id, GROUPING(client_id) FROM orders
      GROUP BY GROUPING SETS ((client_id), ()) ORDER BY 2, client_id`,
    ordered: true,
  },
  {
    sql: `WITH calendario(mes) AS (
    SELECT '2025-01' UNION ALL SELECT '2025-02' UNION ALL SELECT '2025-03'
    UNION ALL SELECT '2025-04' UNION ALL SELECT '2025-05'
), ventas AS (
    SELECT substr(day_key, 1, 7) AS mes, SUM(net_cents) AS neto_cent
    FROM revenue GROUP BY substr(day_key, 1, 7)
)
SELECT c.mes, COALESCE(v.neto_cent, 0) AS neto_cent
FROM calendario AS c LEFT JOIN ventas AS v ON c.mes = v.mes
ORDER BY c.mes`,
    ordered: true,
  },
  {
    sql: 'SELECT client_id, COALESCE(country, "Display Name", \'none\') AS name FROM client ORDER BY client_id, name',
    ordered: true,
  },
  { sql: 'SELECT COALESCE(0, order_id) AS first_integer FROM orders' },
  {
    sql: `WITH versions(client, label, starts, ends) AS (
        SELECT 'a','before', 0, 2 UNION ALL SELECT 'a','after', 2, 3
      )
      SELECT o.client_id, o.order_id, v.label
      FROM orders AS o
      LEFT JOIN versions v ON v.client=o.client_id AND o.order_id >= v.starts AND o.order_id < v.ends
      ORDER BY o.order_id`,
    ordered: true,
  },
  {
    sql: `WITH codes(key, label) AS (
        SELECT 'a','north' UNION ALL SELECT 'a','north' UNION ALL SELECT 'b','south'
      )
      SELECT c.client_id, l.label AS old_label, r.label AS new_label
      FROM client c JOIN codes l ON c.client_id=l.key JOIN codes r ON l.key=r.key
      ORDER BY c.client_id`,
    ordered: true,
  },
  {
    sql: `WITH by_customer(customer) AS (
        SELECT client_id, order_id FROM orders ORDER BY order_id LIMIT 2
      )
      SELECT customer, order_id FROM by_customer ORDER BY order_id`,
    ordered: true,
  },
  { sql: 'SELECT count(*) AS rows, count(country) AS known_country FROM client' },
  {
    sql: `SELECT country, count(*) AS rows, count("Display Name") AS known_names
      FROM client GROUP BY country ORDER BY country NULLS FIRST`,
    ordered: true,
  },
  {
    sql: `SELECT client_id, count(*) AS rows,
      count(country) FILTER (WHERE country <> 'GB') AS filtered_country,
      count(*) FILTER (WHERE country IS NULL) AS missing_country
      FROM client GROUP BY client_id ORDER BY client_id`,
    ordered: true,
  },
  {
    sql: `SELECT client_id, count(*) AS rows,
      sum(order_id) FILTER (WHERE amount IS NOT NULL) AS filtered_total
      FROM orders GROUP BY client_id ORDER BY client_id`,
    ordered: true,
  },
  {
    sql: `SELECT client_id, count(order_id) FILTER (WHERE amount IS NOT NULL) AS qualifying,
      sum(CASE WHEN amount IS NOT NULL THEN order_id ELSE 0 END) AS selected_total,
      sum(CASE WHEN amount IS NOT NULL THEN order_id END) AS selected_or_null
      FROM orders GROUP BY client_id ORDER BY client_id`,
    ordered: true,
  },
  {
    sql: 'SELECT client_id FROM client EXCEPT SELECT client_id FROM client ORDER BY client_id',
    ordered: true,
  },
  {
    sql: `SELECT country AS market FROM client
      UNION ALL SELECT country AS other_name FROM client
      ORDER BY market NULLS FIRST OFFSET 1 LIMIT 4`,
    ordered: true,
  },
  {
    sql: `(SELECT order_id FROM orders ORDER BY order_id DESC LIMIT 4)
      INTERSECT ALL (SELECT order_id FROM orders ORDER BY order_id LIMIT 3)
      ORDER BY 1`,
    ordered: true,
  },
  {
    sql: `SELECT country FROM client EXCEPT ALL
      (SELECT country FROM client WHERE country = 'ES'
       UNION SELECT country FROM client WHERE country IS NULL) ORDER BY country NULLS FIRST`,
    ordered: true,
  },
  {
    sql: `SELECT client_id, order_id,
      ROW_NUMBER() OVER (PARTITION BY client_id ORDER BY order_id) AS position
      FROM orders ORDER BY client_id, order_id`,
    ordered: true,
  },
  {
    sql: `SELECT client_id, ROW_NUMBER() OVER recent AS position
      FROM orders WINDOW recent AS (PARTITION BY client_id ORDER BY order_id DESC NULLS LAST)
      ORDER BY client_id, position LIMIT 3`,
    ordered: true,
  },
  {
    sql: `SELECT country, client_id, RANK() OVER w AS position,
      DENSE_RANK() OVER w AS dense_position,
      ROW_NUMBER() OVER (ORDER BY country NULLS FIRST, client_id) AS row_position
      FROM client WINDOW w AS (ORDER BY country NULLS FIRST)
      ORDER BY country NULLS FIRST, client_id`,
    ordered: true,
  },
  {
    sql: `WITH base AS (SELECT client_id, order_id FROM orders),
      ranked AS (
        SELECT client_id, order_id, ROW_NUMBER() OVER (PARTITION BY client_id ORDER BY order_id) AS position
        FROM base
      )
      SELECT client_id, order_id FROM ranked WHERE position <= 2 ORDER BY client_id, order_id`,
    ordered: true,
  },
  {
    sql: `SELECT c.client_id, o.order_id FROM client c
      LEFT JOIN orders o ON o.client_id = c.client_id AND o.order_id = 5
      ORDER BY c.client_id, o.order_id`,
    ordered: true,
  },
  {
    sql: 'SELECT DISTINCT ON (country) country, client_id FROM client ORDER BY country NULLS FIRST, client_id DESC',
    ordered: true,
  },
  {
    sql: 'SELECT DISTINCT ON (client_id) client_id, order_id FROM orders ORDER BY client_id, order_id DESC LIMIT 2',
    ordered: true,
  },
  {
    sql: `SELECT s.client_id, s.order_id FROM orders s
      WHERE s.order_id > 0 AND NOT EXISTS (
        SELECT 1 FROM orders earlier
        WHERE earlier.client_id = s.client_id AND earlier.order_id < s.order_id
      ) ORDER BY s.client_id, s.order_id`,
    ordered: true,
  },
  {
    sql: 'SELECT amount FROM prices WHERE CAST(amount AS numeric(12,2)) = total ORDER BY amount',
    ordered: true,
  },
  { sql: 'SELECT * FROM client' },
  { sql: 'SELECT country FROM client WHERE country IS NOT NULL', publicationSubset: true },
  { sql: 'SELECT c.* FROM client AS c' },
  { sql: 'SELECT country AS market, client_id FROM client' },
  { sql: 'SELECT "Display Name" AS "Visible Name" FROM client' },
  {
    sql: 'SELECT "Country" FROM (SELECT country AS "Country" FROM "ClientModels") AS s',
    quotedInput: true,
  },
  { sql: "SELECT client_id FROM client WHERE country = 'ES'" },
  { sql: "SELECT client_id FROM client WHERE country = ''" },
  { sql: "SELECT client_id FROM client WHERE NOT (country = 'ES' AND country IS NOT NULL)" },
  { sql: "SELECT client_id FROM client WHERE country IS NULL OR country <> 'GB'" },
  { sql: 'SELECT client_id FROM client WHERE TRUE' },
  { sql: 'SELECT client_id FROM client WHERE FALSE' },
  ...['INNER', 'LEFT', 'RIGHT', 'FULL'].map((kind) => ({
    sql: `SELECT c.client_id AS client, o.order_id FROM client c ${kind} JOIN orders o ON c.client_id = o.client_id`,
  })),
  {
    sql: 'SELECT o.order_id, c.country AS market FROM client c JOIN orders o ON c.client_id = o.client_id AND o.order_id::text <> c.country',
  },
  {
    sql: 'SELECT c.country, o.order_id FROM client c LEFT JOIN (SELECT client_id, order_id FROM orders WHERE amount IS NOT NULL) o ON c.client_id = o.client_id',
  },
  {
    sql: 'SELECT c.country, o.order_id FROM client c JOIN orders o ON CAST(1 AS bigint) = CAST(1 AS bigint)',
  },
  {
    sql: 'SELECT c.country, o.order_id FROM client c JOIN orders o ON CAST(-9223372036854775808 AS bigint) < CAST(9223372036854775807 AS bigint)',
  },
  {
    sql: 'SELECT c.country, o.order_id FROM client c JOIN orders o ON CAST(0 AS bigint) = CAST(1 AS bigint)',
  },
  { sql: 'SELECT c.country, o.order_id FROM client c CROSS JOIN orders o' },
  { sql: 'SELECT a.client_id, b.country FROM client a JOIN client b ON a.client_id = b.client_id' },
  {
    sql: 'SELECT s.market FROM (SELECT country AS market FROM client WHERE country IS NOT NULL) s',
  },
  {
    sql: 'SELECT client_id FROM client ORDER BY country ASC NULLS FIRST, client_id ASC',
    ordered: true,
  },
  {
    sql: 'SELECT client_id AS country FROM client ORDER BY country DESC, client.country ASC',
    ordered: true,
  },
  {
    sql: 'SELECT order_id, amount FROM orders ORDER BY 1 DESC NULLS LAST LIMIT 3 OFFSET 0',
    ordered: true,
  },
  { sql: 'SELECT country FROM client LIMIT 0', ordered: true },
  {
    sql: 'SELECT order_id FROM orders ORDER BY order_id LIMIT 9007199254740993 OFFSET 1',
    ordered: true,
  },
  { sql: 'SELECT country FROM client LIMIT ALL OFFSET 0' },
];
