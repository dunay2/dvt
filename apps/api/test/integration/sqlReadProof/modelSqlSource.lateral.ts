/** PostgreSQL determines the rows and types both before and after each correlated model reopens. */
const best = `SELECT o.order_id AS k, o.amount FROM orders o
              WHERE o.client_id = c.client_id
              ORDER BY o.amount DESC NULLS LAST, o.order_id`;
const prefix = 'SELECT c.client_id, pick.k, pick.amount FROM client c';
const order = 'ORDER BY c.client_id, pick.k';

export const lateralCases = [
  `${prefix} CROSS JOIN LATERAL (${best} LIMIT 1) pick ${order}`,
  `${prefix} LEFT JOIN LATERAL (${best} LIMIT 1) pick ON TRUE ${order}`,
  `${prefix} CROSS JOIN LATERAL (${best} LIMIT 2 OFFSET 1) pick ${order}`,
  `${prefix} CROSS JOIN LATERAL (${best} OFFSET 1) pick ${order}`,
  `${prefix} CROSS JOIN LATERAL (${best} LIMIT 0) pick ${order}`,
  `${prefix} JOIN LATERAL (${best} LIMIT 1) pick ON pick.amount IS NULL ${order}`,
  `SELECT c.client_id AS outer_id, q.* FROM client c, LATERAL (
     SELECT * FROM orders WHERE client_id=c.client_id ORDER BY amount DESC NULLS LAST, 2 LIMIT 1
   ) q ORDER BY outer_id, q.order_id`,
  `SELECT c.client_id, q.k FROM client c CROSS JOIN LATERAL (
     SELECT o.order_id AS k FROM orders o WHERE o.client_id=c.client_id
   ) q ORDER BY c.client_id,q.k`,
  `SELECT l.customer_id AS id, l.net_cents AS threshold, next_sale.d, next_sale.n
     FROM revenue l CROSS JOIN LATERAL (
       SELECT r.day_key AS d, r.net_cents AS n FROM revenue r
       WHERE r.customer_id=l.customer_id AND r.net_cents>=l.net_cents
       ORDER BY n, r.day_key FETCH FIRST 1 ROW ONLY
     ) next_sale ORDER BY id, threshold, next_sale.d, next_sale.n`,
  `WITH clients AS (SELECT client_id FROM client)
   SELECT c.client_id, latest.k FROM clients c CROSS JOIN LATERAL (
     SELECT o.order_id AS k FROM orders o WHERE o.client_id=c.client_id
     ORDER BY o.amount DESC, k LIMIT 1
   ) latest ORDER BY c.client_id, latest.k`,
].map((sql) => ({ sql, ordered: true }));
