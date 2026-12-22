/** PostgreSQL, including field metadata, is the oracle before and after each analytic Model reopens. */
import type { ModelSqlSourceContext } from '@dvt/postgres-projection';
import type { Client } from 'pg';
import { expect } from 'vitest';

import { modelSqlSourceDatasets, seedModelSqlSourceFixtures } from './modelSqlSource.fixtures.js';
import { physicalRoundTrip } from './modelSqlSourceEquivalence.fixtures.js';

export async function assertConditionalOverflow(
  client: Client,
  context: ModelSqlSourceContext
): Promise<void> {
  await seedModelSqlSourceFixtures(client, modelSqlSourceDatasets[1]);
  const sql = `SELECT SUM(CASE WHEN customer_id = 1 THEN net_cents + 1 ELSE 0 END) AS total FROM revenue`;
  const projections = await physicalRoundTrip(context, { sql });
  for (const statement of [{ sql }, ...projections]) {
    await expect(client.query(statement.sql)).rejects.toMatchObject({ code: '22003' });
  }
}

export async function assertMonthlySeries(
  client: Client,
  context: ModelSqlSourceContext
): Promise<void> {
  await client.query(`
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
    const { fields, rows } = await client.query(projected.sql);
    expect(fields.map(({ dataTypeID }) => dataTypeID)).toEqual([25, 1700, 1700, 1700]);
    expect(rows).toEqual([
      { mes: '2025-01', neto_cent: '50000', previo_cent: null, diferencia_cent: null },
      { mes: '2025-02', neto_cent: '40000', previo_cent: '50000', diferencia_cent: '-10000' },
      { mes: '2025-03', neto_cent: '23450', previo_cent: '40000', diferencia_cent: '-16550' },
      { mes: '2025-04', neto_cent: '44400', previo_cent: '23450', diferencia_cent: '20950' },
    ]);
  }
}

const shares = `WITH grouped AS (
 SELECT customer_id, day_key, SUM(net_cents) AS n
 FROM revenue WHERE customer_id >= 7 OR customer_id = 2 GROUP BY customer_id, day_key
)
SELECT customer_id, day_key,
 ROUND(100.0 * n / NULLIF(SUM(n) OVER (PARTITION BY customer_id),0),2) AS pct
FROM grouped ORDER BY customer_id,day_key`;

export async function assertRoundedShares(
  client: Client,
  context: ModelSqlSourceContext
): Promise<void> {
  await seedModelSqlSourceFixtures(client, modelSqlSourceDatasets[1]!);
  const expected = [null, '1.00', '1.01', '1.01', '-1.00', '-1.01', '-1.01', '100.00', null, null];
  const projected = await physicalRoundTrip(context, { sql: shares });
  for (const query of [shares, ...projected.map((item) => item.sql)]) {
    const { rows, fields } = await client.query<{ pct: string | null }>(query);
    expect(rows.map((row) => row.pct)).toEqual(expected);
    expect(fields[2]).toMatchObject({ name: 'pct', dataTypeID: 1700, dataTypeModifier: -1 });
  }
}

export async function assertShareOverflow(
  client: Client,
  context: ModelSqlSourceContext
): Promise<void> {
  await seedModelSqlSourceFixtures(client, modelSqlSourceDatasets[1]!);
  const sql = shares.replace('0),2)', '0),38)');
  const { rows } = await client.query<{ pct: string | null }>(sql);
  expect(rows[1]?.pct).toMatch(/^1\.0049999/);
  for (const projection of await physicalRoundTrip(context, { sql })) {
    await expect(client.query(projection.sql)).rejects.toMatchObject({ code: '22003' });
  }
}
