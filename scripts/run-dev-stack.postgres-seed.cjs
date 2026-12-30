/**
 * Owned concern: prepare deterministic external PostgreSQL source fixtures.
 * @baseline GH-3021: PCV1 authoring must consume real inputs, never seeded graph or Run state.
 * @decision Keep the default source SQL unchanged; require explicit PCV1 preparation by the LIVE owner.
 * @consequence Only the claimed proof lease receives the additional acceptance inputs.
 * @version 1.0.0
 */
module.exports = () =>
  `
CREATE SCHEMA IF NOT EXISTS raw;

DROP TABLE IF EXISTS public.source_1;
CREATE TABLE public.source_1 (
  order_id integer PRIMARY KEY,
  customer text NOT NULL,
  amount numeric(12, 2) NOT NULL
);
INSERT INTO public.source_1 (order_id, customer, amount) VALUES
  (1, 'Ada', 125.50),
  (2, 'Grace', 98.00),
  (3, 'Linus', 212.75);
ANALYZE public.source_1;

DROP TABLE IF EXISTS raw.orders;
CREATE TABLE raw.orders (
  order_id text PRIMARY KEY,
  client_id text NOT NULL,
  customer text NOT NULL,
  amount numeric(12, 2) NOT NULL
);
INSERT INTO raw.orders (order_id, client_id, customer, amount) VALUES
  ('1', 'C-001', 'Ada', 125.50),
  ('2', 'C-014', 'Grace', 98.00),
  ('3', 'C-001', 'Linus', 212.75);
ANALYZE raw.orders;

DROP TABLE IF EXISTS raw.client;
CREATE TABLE raw.client (
  client_id text PRIMARY KEY,
  country text NOT NULL
);
INSERT INTO raw.client (client_id, country) VALUES
  ('C-001', 'ES'),
  ('C-014', 'US');
ANALYZE raw.client;

DROP TABLE IF EXISTS raw.order_details;
CREATE TABLE raw.order_details (
  order_id text NOT NULL,
  product text NOT NULL
);
INSERT INTO raw.order_details (order_id, product) VALUES
  ('1', 'Book'),
  ('2', 'Pen'),
  ('3', 'Laptop');
ANALYZE raw.order_details;
`.trim();

const pcv1Sql = `
BEGIN;
CREATE SCHEMA pcv1;
CREATE TABLE pcv1.customers (
  customer_id bigint PRIMARY KEY,
  customer_name text
);
INSERT INTO pcv1.customers (customer_id, customer_name) VALUES
  (10, ' Ana '),
  (20, ' Luis '),
  (30, NULL);
CREATE TABLE pcv1.orders (
  order_id bigint PRIMARY KEY,
  customer_id bigint NOT NULL,
  amount bigint NOT NULL
);
INSERT INTO pcv1.orders (order_id, customer_id, amount) VALUES
  (1, 10, 100),
  (2, 20, 200),
  (3, 30, 300),
  (4, 99, 400);
CREATE TABLE pcv1.demo_sales_customers (
  customer_id integer NOT NULL
);
INSERT INTO pcv1.demo_sales_customers VALUES
  (-2147483648), (7), (7), (2147483647), (1);
CREATE TABLE pcv1.demo_sales_lines (
  customer_id int4,
  sale_day date,
  price numeric(10,2),
  recorded timestamp(6) without time zone,
  observed timestamp(6) with time zone
);
INSERT INTO pcv1.demo_sales_lines VALUES
  (-2147483648, '2000-01-01', -99999999.99, '2000-01-01 00:00:00.000001', '2000-01-01 01:00:00.000001+01'),
  (7, NULL, 0.00, NULL, NULL),
  (7, '2024-01-01', NULL, NULL, NULL),
  (2147483647, '2024-02-29', 99999999.99, '2024-02-29 23:59:59.123456', '2024-02-29 19:59:59.123456-04'),
  (NULL, NULL, 1, NULL, NULL),
  (-1, NULL, 2, NULL, NULL);
ANALYZE pcv1.customers;
ANALYZE pcv1.orders;
COMMIT;
`;

// The worksheet bank uses the lab's public names, with an unsold customer and a genuine NULL
// region. Both the original and the model read this immutable view in the same disposable lease.
const analyticalWorksheetSql = `
BEGIN;
CREATE SCHEMA demo_sales_stage;
CREATE TABLE raw.demo_sales_customers(customer_id integer PRIMARY KEY, region_name text);
INSERT INTO raw.demo_sales_customers VALUES
 (1,'Europa'),(2,'Europa'),(3,'América'),(4,'Europa'),(5,'América'),(6,NULL),(7,'América');
CREATE TABLE raw.demo_sales_products(product_id integer PRIMARY KEY, category_name text, subcategory_name text);
INSERT INTO raw.demo_sales_products VALUES
 (1,'Casa','Café'),(2,'Casa','Café'),(3,'Casa','Agua'),
 (4,'Tienda','Papel'),(5,'Tienda','Papel'),(6,'Tienda','Tinta');
CREATE VIEW demo_sales_stage.staged_sales_lines AS
WITH sales AS (
 SELECT n AS sales_line_id, (n - 1) / 3 AS order_index,
        1 + (n - 1) % 3 AS order_line_number,
        1 + (n - 1) % 4 AS quantity, (8.50 + ((7 * n) % 23) * 2)::numeric(10,2) AS unit_price,
        (CASE WHEN n % 5 = 0 THEN 2.50 ELSE 0 END)::numeric(10,2) AS discount_amount
 FROM generate_series(1,72) s(n)
), lines AS (
 SELECT sales_line_id, 1000 + order_index AS order_id, order_line_number,
        date '2025-01-03' + 5 * order_index AS order_date,
        1 + order_index % 6 AS customer_id, 1 + (sales_line_id - 1 + order_index) % 6 AS product_id,
        quantity, unit_price, discount_amount, (quantity * unit_price)::numeric(14,2) AS gross_amount,
        (quantity * unit_price - discount_amount)::numeric(14,2) AS net_amount
 FROM sales
)
SELECT lines.*, sales_line_id::bigint AS sales_line_key, order_id::bigint AS order_key,
       to_char(order_date, 'YYYY-MM-DD') AS day_key, customer_id::bigint AS customer_key,
       product_id::bigint AS product_key, quantity::bigint AS units, (net_amount * 100)::bigint AS net_cents
FROM lines;

-- Restore the six lab customers separately. Customer 7 and the NULL region stay in the bank.
CREATE VIEW demo_sales_stage.demo_customers AS
 SELECT customer_id, COALESCE(region_name,'América') AS region_name
 FROM raw.demo_sales_customers WHERE customer_id <= 6;

-- Equal sales and returns in América. Keep the two positive groups, including the NULL key.
CREATE VIEW demo_sales_stage.zero_region AS
 SELECT customer_id, order_key, units,
        CASE customer_id WHEN 3 THEN 1 WHEN 5 THEN -1 ELSE net_cents END AS net_cents
 FROM demo_sales_stage.staged_sales_lines;

-- Raise Café from 38,150 to 54,300 cents, tying Agua just above Papel.
CREATE VIEW demo_sales_stage.january_tie AS
 SELECT product_id, day_key,
        CASE WHEN sales_line_key = 1 THEN net_cents + 16150 ELSE net_cents END AS net_cents
 FROM demo_sales_stage.staged_sales_lines WHERE day_key < '2025-02-01';

-- Reverse the entire 554,100 cents against Casa so both categories stay nonzero.
CREATE VIEW demo_sales_stage.zero_total AS
 SELECT product_id,
        CASE WHEN sales_line_key = 1 THEN net_cents - 554100 ELSE net_cents END AS net_cents
 FROM demo_sales_stage.staged_sales_lines;

CREATE VIEW demo_sales_stage.reversed_days AS
 SELECT customer_id, order_key, order_line_number,
        CASE order_key WHEN 1000 THEN '2025-02-02' WHEN 1006 THEN '2025-01-03' ELSE day_key END AS day_key
 FROM demo_sales_stage.staged_sales_lines;

CREATE VIEW demo_sales_stage.fifth_tie AS
 SELECT customer_id, sales_line_key,
        CASE WHEN sales_line_key = 38 THEN 7300 ELSE net_cents END AS net_cents
 FROM demo_sales_stage.staged_sales_lines;
COMMIT;
`;

const islandClosureSql = `
BEGIN;
CREATE TABLE pcv1.sales_gc (line_id bigint NOT NULL, amount bigint NOT NULL);
CREATE TABLE pcv1.sales_tf (line_id bigint NOT NULL, amount bigint NOT NULL);
INSERT INTO pcv1.sales_gc VALUES (1, 10), (2, 30), (3, 50);
INSERT INTO pcv1.sales_tf VALUES (4, 20), (5, 40), (6, 60);
COMMIT;
`;

async function executeLiveFixture(
  databaseUrl,
  sql,
  { Client = require('pg').Client } = {},
  verify
) {
  const client = new Client({ connectionString: databaseUrl });
  try {
    await client.connect();
    await client.query(sql);
    await verify?.(client);
  } finally {
    await client.end();
  }
}

module.exports.seedPcv1PostgresProofData = (url, options) =>
  executeLiveFixture(url, pcv1Sql, options);
module.exports.seedIslandClosure = (url, options) =>
  executeLiveFixture(url, islandClosureSql, options);
module.exports.seedAnalyticalWorksheet = (url, options) => {
  const { verifyAnalyticalWorksheet } = require('./verify-analytical-worksheet.cjs');
  return executeLiveFixture(url, analyticalWorksheetSql, options, verifyAnalyticalWorksheet);
};
