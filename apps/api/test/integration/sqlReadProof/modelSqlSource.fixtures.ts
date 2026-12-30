/** Native source fixtures supply logical views independently of canonical SQL rendering. */
import type { ModelSqlSourceContext } from '@dvt/postgres-projection';
import { resolvePostgresFieldType } from '@dvt/postgres-projection';
import type { Client } from 'pg';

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
  await client.query('TRUNCATE physical.client, physical.orders, physical.prices');
  for (const row of dataset.client)
    await client.query('INSERT INTO physical.client VALUES ($1,$2,$3)', [...row]);
  for (const row of dataset.orders)
    await client.query('INSERT INTO physical.orders VALUES ($1,$2,$3)', [...row]);
  for (const row of dataset.prices)
    await client.query('INSERT INTO physical.prices VALUES ($1,$2)', [...row]);
}

export const modelSqlSourceCases = [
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
