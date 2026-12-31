/** PostgreSQL analytical oracle for exact conditional sums, windows, peers and rounding ties. */
const groups = `WITH grouped AS (
  SELECT customer_id, day_key, SUM(net_cents) AS n FROM revenue GROUP BY customer_id, day_key
)`;
const shares = `WITH shares AS (
 SELECT customer_id, SUM(net_cents) AS n FROM revenue GROUP BY customer_id
)`;

export const modelSqlAnalyticsCases = [
  {
    sql: `SELECT sum(CASE WHEN net_cents IS NOT NULL THEN CAST(NULL AS integer) END) AS null_int,
      sum(CASE WHEN net_cents IS NULL THEN CAST(NULL AS bigint) ELSE 1 END) AS mixed,
      sum(CASE WHEN customer_id > 0 THEN CAST(NULL AS numeric(12,2)) END) AS null_money
      FROM revenue`,
    ordered: true,
  },
  {
    sql: `SELECT customer_id,
      sum(CASE WHEN net_cents >= 10000 THEN 1 ELSE 0 END) AS selected,
      sum(CASE WHEN net_cents > 0 THEN 1 END) AS without_else,
      sum(CASE WHEN net_cents > 0 THEN NULL ELSE customer_id END) AS explicit_null,
      sum(CASE WHEN net_cents > 0 THEN customer_id ELSE NULL END) AS nullable_column
      FROM revenue GROUP BY customer_id ORDER BY customer_id`,
    ordered: true,
  },
  {
    sql: `SELECT sum(CASE WHEN net_cents IS NULL THEN 0
            WHEN net_cents > 0 THEN 2147483647 ELSE -2147483648 END) AS balance,
      sum(CASE WHEN net_cents > 0 THEN customer_id ELSE 0 END)
        FILTER (WHERE customer_id IS NULL) AS filtered,
      sum(CASE WHEN net_cents <= 0 THEN NULL ELSE net_cents END) AS wider
      FROM revenue`,
    ordered: true,
  },
  {
    sql: `SELECT sum(CASE WHEN amount IS NOT NULL THEN amount ELSE 0 END) AS with_zero,
      sum(CASE WHEN total IS NOT NULL THEN amount ELSE total END) AS with_total,
      sum(CASE WHEN total IS NULL THEN CAST(NULL AS numeric(12,3)) ELSE amount END) AS extra_scale
      FROM prices`,
    ordered: true,
  },
  {
    sql: `SELECT customer_id, net_cents,
       ROUND(AVG(net_cents) OVER ultimas, 2) AS media_cent,
       COUNT(*) OVER ultimas AS n_marco
       FROM revenue
       WINDOW ultimas AS (ORDER BY customer_id, day_key ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)
       ORDER BY customer_id, n_marco LIMIT 5`,
    ordered: true,
  },
  {
    sql: `SELECT customer_id,
      ROUND(AVG(net_cents) OVER (PARTITION BY customer_id ORDER BY day_key
       ROWS UNBOUNDED PRECEDING), 19) AS cumulative,
      ROUND(AVG(net_cents) OVER (ORDER BY customer_id, day_key
       ROWS BETWEEN CURRENT ROW AND CURRENT ROW), 0) AS rounded
       FROM revenue ORDER BY customer_id, cumulative, rounded`,
    ordered: true,
  },
  {
    sql: `${shares}
  SELECT customer_id, n, ROUND(100.0 * n / NULLIF(SUM(n) OVER (), 0), 2) AS pct
  FROM shares ORDER BY n DESC, customer_id`,
    ordered: true,
  },
  {
    sql: `${groups}
  SELECT customer_id, day_key, n,
    ROUND(100.0 * n / NULLIF(SUM(n) OVER total, 0), 2) AS pct,
    ROUND(0.0050 * n / NULLIF(SUM(n) OVER total, 0), 6) AS fraction,
    COUNT(*) OVER total AS rows
  FROM grouped WINDOW total AS (PARTITION BY customer_id)
  ORDER BY customer_id, day_key`,
    ordered: true,
  },
  {
    sql: `SELECT customer_id, day_key, SUM(net_cents) OVER () AS grand_total,
    COUNT(*) OVER () AS n, SUM(net_cents) OVER peers AS cumulative,
    COUNT(*) OVER peers AS n_peers
  FROM revenue WINDOW peers AS (ORDER BY customer_id)
  ORDER BY customer_id, day_key`,
    ordered: true,
  },
  {
    sql: `${groups}
  SELECT customer_id, day_key,
    ROUND(100.00 * n / NULLIF(SUM(n) OVER (ORDER BY customer_id), 0), 0) AS running,
    NULLIF(n, 0) AS not_zero
  FROM grouped ORDER BY customer_id, day_key`,
    ordered: true,
  },
  {
    sql: `SELECT customer_id, NULLIF(customer_id, customer_id) AS missing,
    NULLIF(net_cents,0) AS amount FROM revenue ORDER BY customer_id, amount`,
    ordered: true,
  },
] as const;
