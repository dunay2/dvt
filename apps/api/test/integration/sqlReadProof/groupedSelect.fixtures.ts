/** Reproduce the 18 + 6 field warehouse entirely inside one PostgreSQL test session. */
import type { ConnectedSourceRef } from '@dvt/contracts';
import { resolvePostgresFieldType, type ModelSqlSourceContext } from '@dvt/postgres-projection';
import type { Client } from 'pg';

export const categoryModel = `SELECT p.category_name AS categoria, count(*) AS lineas,
  sum(s.units) AS unidades, sum(s.net_cents) AS centimos
FROM staged_sales_lines s JOIN dim_product p ON p.product_id = s.product_key
GROUP BY p.category_name ORDER BY p.category_name DESC NULLS LAST`;

export const categoryReference = `SELECT p.category_name::text AS categoria, count(*) AS lineas,
  sum(s.units::numeric(19,0))::numeric(38,0) AS unidades,
  sum(s.net_cents::numeric(19,0))::numeric(38,0) AS centimos
FROM pg_temp.staged_sales_lines s JOIN pg_temp.dim_product p ON p.product_id = s.product_key
GROUP BY p.category_name ORDER BY p.category_name DESC NULLS LAST`;

// Fixed pre-change SQL. Keeping the oracle independent catches accidental column substitutions.
export const categoryBaseline = `SELECT result.c0::text AS categoria, result.c1 AS lineas,
  result.c2::numeric(38,0) AS unidades, result.c3::numeric(38,0) AS centimos
FROM (SELECT i0.c0 AS c0, i0.c1 AS c1, i0.c2 AS c2, i0.c3 AS c3
  FROM (SELECT i0.c21 AS c0, count(*) AS c1,
      sum(i0.c16::numeric(19,0))::numeric(38,0)::numeric AS c2,
      sum(i0.c17::numeric(19,0))::numeric(38,0)::numeric AS c3
    FROM (SELECT i0.*, i1.c0 AS c18, i1.c1 AS c19, i1.c2 AS c20, i1.c3 AS c21,
        i1.c4 AS c22, i1.c5 AS c23
      FROM (SELECT sales_line_id AS c0, order_id AS c1, order_line_number AS c2,
          order_date AS c3, customer_id AS c4, product_id AS c5, quantity AS c6,
          unit_price AS c7, discount_amount AS c8, gross_amount AS c9, net_amount AS c10,
          sales_line_key AS c11, order_key AS c12, day_key AS c13, customer_key AS c14,
          product_key AS c15, units AS c16, net_cents AS c17 FROM pg_temp.staged_sales_lines) AS i0
      JOIN (SELECT product_id AS c0, product_name AS c1, category_id AS c2,
          category_name AS c3, subcategory_id AS c4, subcategory_name AS c5
          FROM pg_temp.dim_product) AS i1 ON i1.c0 = i0.c15) AS i0
    GROUP BY i0.c21) AS i0
  ORDER BY c0 DESC NULLS LAST) AS result ORDER BY result.c0 DESC NULLS LAST`;

type TestSource = ModelSqlSourceContext['inputs'][number] &
  Readonly<{ source: { sourceRef: ConnectedSourceRef } }>;
type NativeColumn = { name: string; type: string };
async function readSource(client: Client, table: string): Promise<TestSource> {
  const { rows } = await client.query<NativeColumn>(
    `SELECT attname AS name, format_type(atttypid, atttypmod) AS type
      FROM pg_catalog.pg_attribute
      WHERE attrelid=to_regclass($1) AND attnum>0 AND NOT attisdropped ORDER BY attnum`,
    ['pg_temp.' + table]
  );
  const sourceRef: ConnectedSourceRef = {
    schemaVersion: 'connected-source-ref.v1',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: 'grouping-proof',
      provider: 'postgres',
    },
    sourceObjectId: 'relation/proof/pg_temp/' + table,
  };
  return {
    nodeId: table,
    sqlName: table,
    columns: rows.map(({ name, type }) => ({
      id: name,
      name,
      type: resolvePostgresFieldType(type, true),
    })),
    source: { names: ['pg_temp', table], sourceRef },
  };
}

export async function categorySources(client: Client): Promise<readonly TestSource[]> {
  await client.query(`
    CREATE TEMP TABLE staged_sales_lines(
      sales_line_id integer, order_id integer, order_line_number integer, order_date date,
      customer_id integer, product_id integer, quantity integer, unit_price numeric(10,2),
      discount_amount numeric(10,2), gross_amount numeric(14,2), net_amount numeric(14,2),
      sales_line_key bigint, order_key bigint, day_key text, customer_key bigint, product_key bigint,
      units bigint, net_cents bigint);
    CREATE TEMP TABLE dim_product(product_id bigint, product_name text, category_id text,
      category_name text, subcategory_id text, subcategory_name text);
    INSERT INTO pg_temp.dim_product (product_id,category_name) VALUES
      (1,'A'),(2,'Z'),(2,'Z'),(3,NULL),(4,'B'),(NULL,'C'),(5,'X');
    INSERT INTO pg_temp.staged_sales_lines(product_id,product_key,units,net_cents) VALUES
      (2,1,-9223372036854775808,0),(2,1,NULL,-71),
      (1,2,9223372036854775807,9223372036854775807),
      (3,3,7,NULL),(4,4,NULL,NULL),(1,100,999,999),(1,NULL,500,500);
    UPDATE pg_temp.staged_sales_lines SET net_amount=9999.99 WHERE product_key=1;
  `);
  return [await readSource(client, 'staged_sales_lines'), await readSource(client, 'dim_product')];
}
