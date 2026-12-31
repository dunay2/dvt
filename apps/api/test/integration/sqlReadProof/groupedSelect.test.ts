/** Exercise the real worksheet compiler, persisted plan codec, producer graph and native CTAS. */
import {
  DVT_SUBSTRAIT_PROFILE_REF_V1,
  DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
  DvtSubstraitSemanticDocumentV1Schema,
  decodeDvtSubstraitPlanV1,
  encodeDvtSubstraitPlanV1,
} from '@dvt/contracts';
import { projectSubstraitProducerGraph } from '@dvt/postgres-projection';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  categoryBaseline,
  categoryModel,
  categoryReference,
  categorySources,
} from './groupedSelect.fixtures.js';
import { compileModelSource, physicalRoundTrip } from './modelSqlSourceEquivalence.fixtures.js';
import { comparePostgresSql } from './oracle.js';

type SubstraitPostgresProjection = Awaited<ReturnType<typeof projectSubstraitProducerGraph>>;
type Sources = Awaited<ReturnType<typeof categorySources>>;
async function reopen(
  inputs: Sources,
  sql: string,
  materializeOutput: boolean
): Promise<SubstraitPostgresProjection> {
  const { plan, sidecar } = await compileModelSource(sql, { inputs });
  const saved = DvtSubstraitSemanticDocumentV1Schema.parse({
    schemaVersion: DVT_SUBSTRAIT_SEMANTIC_DOCUMENT_SCHEMA_VERSION,
    profile: DVT_SUBSTRAIT_PROFILE_REF_V1,
    semanticPlan: encodeDvtSubstraitPlanV1(plan),
    sidecar,
  });
  const document = { plan: decodeDvtSubstraitPlanV1(saved), sidecar: saved.sidecar };
  return projectSubstraitProducerGraph({
    targetId: 'model',
    materializeOutput,
    documents: new Map([['model', document]]),
    sources: new Map(inputs.map((input) => [input.nodeId, input.source.sourceRef])),
    edges: inputs.map(({ nodeId }) => ({ sourceId: nodeId, targetId: 'model' })),
  });
}

const url = process.env['DVT_PG_URL'];
const equal = { equivalent: true, reason: 'equal', differences: 0 };
describe.skipIf(!url)('Grouped physical PostgreSQL SELECT', () => {
  let client: Client;
  let inputs: Sources;
  let result: SubstraitPostgresProjection;
  beforeAll(async () => {
    client = new Client({ connectionString: url });
    await client.connect();
    inputs = await categorySources(client);
    result = await reopen(inputs, categoryModel, true);
  });
  afterAll(async () => {
    await client?.end();
  });

  it('collapses six SELECTs while preserving visible order, aliases and the full source inventory', async () => {
    expect(categoryBaseline.match(/\bSELECT\b/gi)).toHaveLength(6);
    expect(result.sql.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect(result.sql.match(/ORDER BY/gi)).toHaveLength(1);
    expect(result.sql.match(/numeric\(38, 0\)/gi)).toHaveLength(2);
    expect(result.sql).toContain('p.product_id = s.product_key');
    expect(result.sql).not.toMatch(/\.c\d+\b|\bproduct_name\b|numeric\(19,/);
    expect(result.projection.inputs.map((source) => source.columns.length)).toEqual([18, 6]);
    expect(result.orderBy).toEqual([{ name: 'categoria', direction: 'DESC', nulls: 'LAST' }]);
    for (const sql of [categoryBaseline, categoryReference]) {
      expect(await comparePostgresSql(client, sql, result.sql, true)).toEqual(equal);
    }
  });

  it('retains duplicate matches, all-NULL sums, both bigint extremes and NULLS LAST', async () => {
    const data = await client.query({ text: result.sql, rowMode: 'array' });
    expect(data.rows).toEqual([
      ['Z', '2', '18446744073709551614', '18446744073709551614'],
      ['B', '1', null, null],
      ['A', '2', '-9223372036854775808', '-71'],
      [null, '1', '7', null],
    ]);
    const query = await reopen(inputs, categoryModel, false);
    expect(await comparePostgresSql(client, categoryModel, query.sql, true)).toEqual(equal);
  });

  it('materializes the declared output modifiers and supports EXPLAIN without fixing a cost or join algorithm', async () => {
    const explanation = await client.query('EXPLAIN (FORMAT JSON, COSTS FALSE) ' + result.sql);
    expect(explanation.rows[0]['QUERY PLAN'][0].Plan).toHaveProperty('Node Type');
    await client.query('CREATE TEMP TABLE grouped_output AS ' + result.sql);
    const stored = await client.query(`SELECT format_type(atttypid, atttypmod) AS type
      FROM pg_catalog.pg_attribute
      WHERE attrelid='pg_temp.grouped_output'::regclass AND attnum>0 ORDER BY attnum`);
    expect(stored.rows.map((row) => row.type)).toEqual([
      'text',
      'bigint',
      'numeric(38,0)',
      'numeric(38,0)',
    ]);
  });

  it('preserves order by the original grouping field when the output is permuted', async () => {
    const sql = `SELECT SUM(s.units) AS total, p.category_name AS name, COUNT(*) AS n
      FROM staged_sales_lines s JOIN dim_product p ON p.product_id=s.product_key
      GROUP BY p.category_name ORDER BY p.category_name ASC NULLS FIRST`;
    const query = await reopen(inputs, sql, false);
    expect(query.sql.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect(query.orderBy).toEqual([{ name: 'name', direction: 'ASC', nulls: 'FIRST' }]);
    expect(await comparePostgresSql(client, sql, query.sql, true)).toEqual(equal);
  });

  it('keeps one block after projecting the editable namespace and compiling that text again', async () => {
    const projections = await physicalRoundTrip({ inputs }, { sql: categoryModel });
    for (const projection of projections) {
      expect(projection.sql.match(/\bSELECT\b/gi)).toHaveLength(1);
      expect(await comparePostgresSql(client, categoryModel, projection.sql, true)).toEqual(equal);
    }
  });

  it('looks through ordinal-preserving projects and identical sorts without changing their order', async () => {
    const nested = `SELECT x.categoria,x.lineas,x.unidades,x.centimos
      FROM (${categoryModel}) AS x ORDER BY x.categoria DESC NULLS LAST`;
    const query = await reopen(inputs, nested, false);
    expect(query.sql.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect(query.sql.match(/ORDER BY/gi)).toHaveLength(1);
    expect(await comparePostgresSql(client, nested, query.sql, true)).toEqual(equal);
  });

  it('keeps a second sort when the NULL policy differs', async () => {
    const nested = `SELECT x.categoria,x.lineas,x.unidades,x.centimos
      FROM (${categoryModel}) AS x ORDER BY x.categoria DESC NULLS FIRST`;
    const query = await reopen(inputs, nested, false);
    expect(query.sql.match(/ORDER BY/gi)?.length).toBeGreaterThan(1);
    expect(await comparePostgresSql(client, nested, query.sql, true)).toEqual(equal);
  });

  it('does not drop the error from a narrowing cast on a decimal operand', async () => {
    const sql = categoryModel.replace('sum(s.units)', 'sum(CAST(s.net_amount AS numeric(4,0)))');
    const query = await reopen(inputs, sql, true);
    for (const statement of [sql, query.sql]) {
      await expect(client.query(statement)).rejects.toMatchObject({ code: '22003' });
    }
  });
});
