/** Compare shared analytic subtrees with the PostgreSQL source before and after reopening. */
import { createRequire } from 'node:module';

import { resolvePostgresFieldType, type ModelSqlSourceContext } from '@dvt/postgres-projection';
import {
  deriveSubstraitSchemas,
  indexSubstraitRelations,
  RelationAnalysisSession,
  selectDvtSubstraitRelation,
} from '@dvt/substrait-analysis';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { compileModelSource, physicalRoundTrip } from './modelSqlSourceEquivalence.fixtures.js';
import { comparePostgresSql } from './oracle.js';

type Lease = Readonly<{ url: string; dispose(): Promise<void> }>;
const { allocateDisposablePostgresDatabase } = createRequire(import.meta.url)(
  '../../../../../scripts/disposable-postgres-database.cjs'
) as { allocateDisposablePostgresDatabase(url: string, label: string): Promise<Lease> };
const adminUrl = process.env['DVT_PG_URL'];
const context: ModelSqlSourceContext = {
  inputs: [
    {
      nodeId: 'sales-lines',
      sqlName: 'demo_sales_lines',
      columns: ['sales_line_id', 'order_id', 'quantity', 'unit_price', 'discount_amount'].map(
        (name, i) => ({
          id: name,
          name,
          type: resolvePostgresFieldType(i < 3 ? 'integer' : 'numeric(10,2)', false),
        })
      ),
      source: {
        names: ['raw', 'demo_sales_lines'],
        sourceRef: {
          schemaVersion: 'connected-source-ref.v1',
          connectionRef: {
            schemaVersion: 'connection-ref.v1',
            connectionId: 'source-oracle',
            provider: 'postgres',
          },
          sourceObjectId: 'relation/proof/raw/demo_sales_lines',
        },
      },
    },
  ],
};
const control = `WITH versiones AS (
  SELECT sales_line_id AS id, order_id, quantity, unit_price, discount_amount, 1 AS revision
  FROM raw.demo_sales_lines
  UNION ALL
  SELECT sales_line_id, order_id, quantity + 1, unit_price, discount_amount, 0
  FROM raw.demo_sales_lines WHERE sales_line_id<=5
), elegidas AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY id ORDER BY revision DESC) AS rn
  FROM versiones
), pedidos AS (
  SELECT order_id, count(*) AS lineas, sum(quantity) AS unidades,
         sum((quantity * unit_price - discount_amount)*100) AS neto
  FROM elegidas WHERE rn=1 GROUP BY order_id
), control AS (
  SELECT *, LAG(neto) OVER (ORDER BY order_id) AS anterior,
         SUM(neto) OVER (ORDER BY order_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS acumulado
  FROM pedidos
)
SELECT (SELECT count(*) FROM versiones) AS entradas, sum(lineas) AS conservadas,
       count(*) AS pedidos, sum(unidades) AS unidades, sum(neto) AS centimos,
       count(anterior) AS con_anterior,
       (SELECT acumulado FROM control ORDER BY order_id DESC LIMIT 1) AS cierre
FROM control;`;

describe('Shared Canvas relation identity', () => {
  it('exports a session and projects a referenced relation with its dependencies', async () => {
    const document = await compileModelSource(control, context);
    const session = new RelationAnalysisSession({ document, scope: 'shared-query' });
    try {
      await session.query(session.rootId);
      const exported = session.document();
      expect(exported.plan).toEqual(document.plan);
      const { index } = deriveSubstraitSchemas(exported);
      const refs = [...index.relations.values()].filter(
        (item) => item.relation.relType.case === 'reference'
      );
      expect(refs).toHaveLength(4);
      for (const ref of refs) {
        const selected = selectDvtSubstraitRelation(exported, ref.binding.relationId);
        const { index: subset } = deriveSubstraitSchemas(selected);
        expect(subset.rootId).toBe(ref.binding.relationId);
        expect(subset.relations.get(subset.rootId)?.fields).toEqual(ref.fields);
      }
    } finally {
      session.dispose();
    }
  });

  it('edits a shared definition without duplicating it or silently redirecting a consumer', async () => {
    const document = await compileModelSource(control, context);
    const { index } = deriveSubstraitSchemas(document);
    const shared = [...index.relations.values()].filter((item) => item.consumers.length > 1);
    expect(shared).toHaveLength(2);
    const session = new RelationAnalysisSession({ document, scope: 'editor' });
    try {
      const upserts = shared.map((entry) => ({
        ...entry,
        binding: { ...entry.binding, displayName: 'qa revision' },
      }));
      session.apply({ expectedRevision: 0, upserts, removed: [] });
      await session.query(session.rootId);
      const saved = session.document();
      const reopened = deriveSubstraitSchemas(saved);
      for (const { binding, consumers } of shared) {
        const edited = reopened.index.relations.get(binding.relationId)!;
        expect(edited.binding.displayName).toBe('qa revision');
        expect(edited.consumers).toEqual(consumers);
      }
      const ref = index.relations.get(shared[0]!.consumers[0]!)!;
      const relation = globalThis.structuredClone(ref.relation);
      if (relation.relType.case !== 'reference') throw new Error('Expected shared reader');
      relation.relType.value.subtreeOrdinal = 0;
      expect(() =>
        session.apply({ expectedRevision: 1, upserts: [{ ...ref, relation }], removed: [] })
      ).toThrow();
      expect(session.revision).toBe(1);
      expect(session.document()).toEqual(saved);
    } finally {
      session.dispose();
    }
  });

  it('rejects a shared definition that references itself', async () => {
    const document = await compileModelSource(control, context);
    const { index } = deriveSubstraitSchemas(document);
    const nested = [...index.relations.values()].find(
      (item) =>
        item.relation.relType.case === 'reference' &&
        item.relation.relType.value.subtreeOrdinal === 1
    );
    const variant = nested!.relation.relType;
    if (variant.case !== 'reference') throw new Error('Expected nested reference');
    variant.value.subtreeOrdinal = 2;
    expect(indexSubstraitRelations(document)).toMatchObject({
      ok: false,
      error: { code: 'invalid_structure' },
    });
  });
});

describe.skipIf(adminUrl === undefined)('Native shared analytic subtrees', () => {
  let lease: Lease;
  let client: Client;
  beforeAll(async () => {
    lease = await allocateDisposablePostgresDatabase(adminUrl!, 'model_ctes_4156');
    client = new Client({ connectionString: lease.url, query_timeout: 3000 });
    await client.connect();
    await client.query(`CREATE SCHEMA raw;
      CREATE TABLE raw.demo_sales_lines (sales_line_id int NOT NULL,order_id int NOT NULL,
        quantity int NOT NULL,unit_price numeric(10,2) NOT NULL,discount_amount numeric(10,2) NOT NULL);
      INSERT INTO raw.demo_sales_lines SELECT n,(n-1)/3,1+n%4,10.03+n,0.07*n
        FROM generate_series(1,72) n`);
  });
  afterAll(async () => {
    try {
      await client?.end();
    } finally {
      await lease?.dispose();
    }
  });
  it('elides only identity wrappers and preserves positions, aliases and order', async () => {
    const inner =
      'SELECT order_id, sales_line_id FROM raw.demo_sales_lines ORDER BY sales_line_id DESC LIMIT 5';
    const direct = await physicalRoundTrip(context, { sql: inner });
    const same = await physicalRoundTrip(context, { sql: `SELECT * FROM (${inner}) AS s` });
    expect(same.map((result) => result.sql)).toEqual(direct.map((result) => result.sql));
    const sql = `SELECT sales_line_id AS id, order_id AS parent FROM (${inner}) AS s ORDER BY id`;
    for (const result of await physicalRoundTrip(context, { sql })) {
      expect((await comparePostgresSql(client, sql, result.sql, true)).equivalent).toBe(true);
    }
  });

  it.each([
    control,
    control.replaceAll(
      'FROM raw.demo_sales_lines',
      'FROM (SELECT * FROM raw.demo_sales_lines WHERE sales_line_id < 0) lines'
    ),
  ])('keeps global aggregates and nullable scalar results', async (sql) => {
    for (const result of await physicalRoundTrip(context, { sql })) {
      expect((await comparePostgresSql(client, sql, result.sql, true)).equivalent).toBe(true);
      expect((await client.query(result.sql)).rowCount).toBe(1);
      expect(result.sql.match(/raw\.demo_sales_lines/g)).toHaveLength(2);
    }
  });
  it.each([
    'SELECT (SELECT quantity FROM raw.demo_sales_lines) AS qty, COUNT(*) AS n FROM raw.demo_sales_lines',
    'SELECT (SELECT d.quantity FROM raw.demo_sales_lines LIMIT 1) AS qty, COUNT(*) AS n FROM raw.demo_sales_lines d',
    'SELECT (SELECT quantity, order_id FROM raw.demo_sales_lines LIMIT 1) AS qty, COUNT(*) AS n FROM raw.demo_sales_lines',
  ])('refuses non-scalar or correlated input', async (sql) => {
    await expect(physicalRoundTrip(context, { sql })).rejects.toMatchObject({
      name: 'ModelSqlSourceError',
    });
  });
});
