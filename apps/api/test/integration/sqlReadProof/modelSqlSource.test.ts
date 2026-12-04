/** Compare real parser → canonical source compilation → SQL with an independent PostgreSQL oracle. */
import { createRequire } from 'node:module';

import { compileModelSqlSource, type ModelSqlSourceContext } from '@dvt/postgres-projection';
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
    it.each([...modelSqlSourceCases, nestedDirectJoin])('$sql', async (scenario) => {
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
    'WITH c AS (SELECT * FROM client) SELECT * FROM c',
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
});
