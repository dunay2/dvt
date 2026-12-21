/** Original SELECT statements for #4153. Expected rows come from the live worksheet. */
export type WorksheetCase = Readonly<{ id: string; sql: string }>;
export const analyticalExamples: readonly WorksheetCase[] = [
  {
    id: 'Q01',
    sql: `SELECT s.sales_line_key, s.order_key, s.day_key, s.net_cents
FROM demo_sales_stage.staged_sales_lines AS s
ORDER BY s.sales_line_key
LIMIT 3`,
  },
  {
    id: 'Q02',
    sql: `SELECT s.sales_line_key, c.region_name, p.category_name, s.net_cents
FROM demo_sales_stage.staged_sales_lines AS s
JOIN raw.demo_sales_customers AS c ON c.customer_id = s.customer_id
JOIN raw.demo_sales_products AS p ON p.product_id = s.product_id
ORDER BY s.sales_line_key`,
  },
  {
    id: 'Q03',
    sql: `SELECT c.region_name, COUNT(*) AS lineas, COUNT(DISTINCT s.order_key) AS pedidos,
       SUM(s.units) AS unidades, SUM(s.net_cents) AS neto_cent
FROM demo_sales_stage.staged_sales_lines AS s
JOIN raw.demo_sales_customers AS c ON c.customer_id = s.customer_id
GROUP BY c.region_name
HAVING SUM(s.net_cents) > 0
ORDER BY neto_cent DESC, c.region_name`,
  },
  {
    id: 'Q04',
    sql: `SELECT s.customer_id, s.sales_line_key,
       ROW_NUMBER() OVER (PARTITION BY s.customer_id ORDER BY s.sales_line_key) AS posicion
FROM demo_sales_stage.staged_sales_lines AS s
ORDER BY s.customer_id, s.sales_line_key`,
  },
  {
    id: 'Q05',
    sql: `WITH ventas AS (
    SELECT substr(s.day_key, 1, 7) AS mes, p.subcategory_name AS subcategoria,
           SUM(s.net_cents) AS neto_cent
    FROM demo_sales_stage.staged_sales_lines AS s
    JOIN raw.demo_sales_products AS p ON p.product_id = s.product_id
    GROUP BY substr(s.day_key, 1, 7), p.subcategory_name
), ranking AS (
    SELECT mes, subcategoria, neto_cent,
           DENSE_RANK() OVER (PARTITION BY mes ORDER BY neto_cent DESC) AS puesto
    FROM ventas
)
SELECT mes, subcategoria, neto_cent, puesto
FROM ranking
WHERE puesto <= 2
ORDER BY mes, puesto, subcategoria`,
  },
  {
    id: 'Q06',
    sql: `WITH meses AS (
    SELECT substr(day_key, 1, 7) AS mes, SUM(net_cents) AS neto_cent
    FROM demo_sales_stage.staged_sales_lines
    GROUP BY substr(day_key, 1, 7)
), comparacion AS (
    SELECT mes, neto_cent, LAG(neto_cent) OVER (ORDER BY mes) AS previo_cent
    FROM meses
)
SELECT mes, neto_cent, previo_cent, neto_cent - previo_cent AS diferencia_cent
FROM comparacion
ORDER BY mes`,
  },
  {
    id: 'Q07',
    sql: `WITH meses AS (
    SELECT substr(day_key, 1, 7) AS mes, SUM(net_cents) AS neto_cent
    FROM demo_sales_stage.staged_sales_lines
    GROUP BY substr(day_key, 1, 7)
)
SELECT mes, neto_cent,
       SUM(neto_cent) OVER (ORDER BY mes ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS acumulado_cent
FROM meses
ORDER BY mes`,
  },
  {
    id: 'Q08',
    sql: `SELECT sales_line_key, net_cents,
       ROUND(AVG(net_cents) OVER ultimas, 2) AS media_cent,
       COUNT(*) OVER ultimas AS n_marco
FROM demo_sales_stage.staged_sales_lines
WINDOW ultimas AS (ORDER BY sales_line_key ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
ORDER BY sales_line_key
LIMIT 5`,
  },
  {
    id: 'Q09',
    sql: `WITH ventas AS (
    SELECT p.category_name AS categoria, SUM(s.net_cents) AS neto_cent
    FROM demo_sales_stage.staged_sales_lines AS s
    JOIN raw.demo_sales_products AS p ON p.product_id = s.product_id
    GROUP BY p.category_name
)
SELECT categoria, neto_cent,
       ROUND(100.0 * neto_cent / NULLIF(SUM(neto_cent) OVER (), 0), 2) AS cuota_pct
FROM ventas
ORDER BY neto_cent DESC, categoria`,
  },
  {
    id: 'Q10',
    sql: `SELECT s.customer_id, s.order_key, s.day_key
FROM demo_sales_stage.staged_sales_lines AS s
WHERE s.order_line_number = 1
  AND NOT EXISTS (
      SELECT 1 FROM demo_sales_stage.staged_sales_lines AS anterior
      WHERE anterior.customer_id = s.customer_id
        AND anterior.order_key < s.order_key
  )
ORDER BY s.customer_id`,
  },
  {
    id: 'Q11',
    sql: `SELECT c.customer_id FROM raw.demo_sales_customers AS c
EXCEPT
SELECT s.customer_id FROM demo_sales_stage.staged_sales_lines AS s
ORDER BY customer_id`,
  },
  {
    id: 'Q12',
    sql: `SELECT s.sales_line_key, s.net_cents
FROM demo_sales_stage.staged_sales_lines AS s
WHERE s.customer_id = 1
UNION ALL
SELECT s.sales_line_key, s.net_cents
FROM demo_sales_stage.staged_sales_lines AS s
WHERE s.customer_id = 2
ORDER BY sales_line_key`,
  },
  {
    id: 'Q13',
    sql: `SELECT c.region_name, GROUPING(c.region_name) AS es_total,
       SUM(s.net_cents) AS neto_cent
FROM demo_sales_stage.staged_sales_lines AS s
JOIN raw.demo_sales_customers AS c ON c.customer_id = s.customer_id
GROUP BY GROUPING SETS ((c.region_name), ())
ORDER BY es_total, c.region_name`,
  },
  {
    id: 'Q14',
    sql: `WITH versiones (cliente, version, desde, hasta) AS (
    SELECT 1, 'A', '2025-01-01', '2025-02-02'
    UNION ALL SELECT 1, 'B', '2025-02-02', '9999-12-31'
)
SELECT s.sales_line_key, s.day_key, v.version
FROM demo_sales_stage.staged_sales_lines AS s
JOIN versiones AS v ON v.cliente = s.customer_id
 AND s.day_key >= v.desde AND s.day_key < v.hasta
ORDER BY s.sales_line_key`,
  },
  {
    id: 'Q15',
    sql: `SELECT s.sales_line_key, s.net_cents
FROM demo_sales_stage.staged_sales_lines AS s
WHERE s.customer_id = 1
ORDER BY s.net_cents DESC, s.sales_line_key
LIMIT 5`,
  },
  {
    id: 'Q16',
    sql: `SELECT c.customer_id, c.region_name,
       RANK() OVER (ORDER BY c.region_name) AS rango,
       DENSE_RANK() OVER (ORDER BY c.region_name) AS rango_denso,
       ROW_NUMBER() OVER (ORDER BY c.region_name, c.customer_id) AS fila
FROM raw.demo_sales_customers AS c
ORDER BY c.region_name, c.customer_id`,
  },
  {
    id: 'Q17',
    sql: `WITH calendario(mes) AS (
    SELECT '2025-01' UNION ALL SELECT '2025-02' UNION ALL SELECT '2025-03'
    UNION ALL SELECT '2025-04' UNION ALL SELECT '2025-05'
), ventas AS (
    SELECT substr(day_key, 1, 7) AS mes, SUM(net_cents) AS neto_cent
    FROM demo_sales_stage.staged_sales_lines GROUP BY substr(day_key, 1, 7)
)
SELECT c.mes, COALESCE(v.neto_cent, 0) AS neto_cent
FROM calendario AS c LEFT JOIN ventas AS v ON c.mes = v.mes
ORDER BY c.mes`,
  },
  {
    id: 'Q18',
    sql: `SELECT s.customer_id, COUNT(*) AS lineas,
       COUNT(*) FILTER (WHERE s.net_cents >= 10000) AS alto_valor,
       SUM(s.net_cents) FILTER (WHERE s.net_cents >= 10000) AS neto_alto_cent
FROM demo_sales_stage.staged_sales_lines AS s
GROUP BY s.customer_id ORDER BY s.customer_id`,
  },
  {
    id: 'Q19',
    sql: `SELECT c.customer_id, s.sales_line_key
FROM raw.demo_sales_customers AS c
LEFT JOIN demo_sales_stage.staged_sales_lines AS s
  ON s.customer_id = c.customer_id AND s.order_key = 1000
ORDER BY c.customer_id, s.sales_line_key`,
  },
  {
    id: 'Q20',
    sql: `SELECT DISTINCT ON (s.customer_id) s.customer_id, s.order_key, s.sales_line_key
FROM demo_sales_stage.staged_sales_lines AS s
ORDER BY s.customer_id, s.order_key DESC, s.sales_line_key DESC`,
  },
];
