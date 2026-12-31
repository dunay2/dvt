/** Native regression for a Flow whose output is just the column contract of its source. */
import { projectSubstraitProducerGraph } from '@dvt/postgres-projection';
import { deriveSubstraitSchemas, isExternalReadRelation } from '@dvt/substrait-analysis';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { categorySources } from './groupedSelect.fixtures.js';
import { compileModelSource, physicalRoundTrip } from './modelSqlSourceEquivalence.fixtures.js';
import { comparePostgresSql } from './oracle.js';

const fields = [
  'sales_line_id',
  'order_id',
  'order_line_number',
  'order_date',
  'customer_id',
  'product_id',
  'quantity',
  'unit_price',
  'discount_amount',
  'gross_amount',
  'net_amount',
  'sales_line_key',
  'order_key',
  'day_key',
  'customer_key',
  'product_key',
  'units',
  'net_cents',
];
const table = 'pg_temp.staged_sales_lines';
const expected = 'SELECT ' + fields.join(', ') + ' FROM ' + table;
const slots = fields.map((name, i) => name + ' AS c' + i);
const exported = fields.map((name, i) => 'result.c' + i + ' AS ' + name);
const baseline =
  'SELECT ' +
  exported.join(', ') +
  ' FROM (SELECT ' +
  slots.join(', ') +
  ' FROM ' +
  table +
  ') AS result';
const model = 'SELECT * FROM staged_sales_lines';
const equal = { equivalent: true, reason: 'equal', differences: 0 };
const url = process.env['DVT_PG_URL'];

describe.skipIf(!url)('Single PostgreSQL read across 18 published fields', () => {
  let client: Client;
  let inputs: Awaited<ReturnType<typeof categorySources>>;
  beforeAll(async () => {
    client = new Client({ connectionString: url });
    await client.connect();
    inputs = (await categorySources(client)).slice(0, 1);
    await client.query(
      'INSERT INTO pg_temp.staged_sales_lines SELECT * FROM pg_temp.staged_sales_lines LIMIT 1'
    );
    await client.query(
      'ALTER TABLE pg_temp.staged_sales_lines ADD COLUMN later_column boolean DEFAULT true'
    );
  });
  afterAll(async () => {
    await client?.end();
  });

  it('keeps duplicates, nulls, types, typmods and order of fields when reopening with a wider physical relation', async () => {
    const outputs = await physicalRoundTrip({ inputs }, { sql: model });
    for (const { sql } of outputs) {
      expect(sql.replace(/\s+/g, ' ').trim()).toBe(expected);
      expect(await comparePostgresSql(client, baseline, sql)).toEqual(equal);
    }
  });

  it('selects the same named Read for inspection and materializes its complete output contract', async () => {
    const document = await compileModelSource(model, { inputs });
    const read = [...deriveSubstraitSchemas(document).index.relations.values()].find(
      isExternalReadRelation
    )!;
    const graph = {
      targetId: 'model',
      documents: new Map([['model', document]]),
      edges: inputs.map(({ nodeId }) => ({ sourceId: nodeId, targetId: 'model' })),
      sources: new Map(inputs.map((input) => [input.nodeId, input.source.sourceRef])),
    };
    const selected = await projectSubstraitProducerGraph({
      ...graph,
      relationId: read.binding.relationId,
    });
    expect(selected.sql.replace(/\s+/g, ' ').trim()).toBe(expected);
    expect(selected.projection.resultRelationId).toBe(read.binding.relationId);
    expect(selected.projection.inputs[0]?.columns).toHaveLength(18);
    const materialized = await projectSubstraitProducerGraph({ ...graph, materializeOutput: true });
    expect(materialized.sql.match(/\bSELECT\b/gi)).toHaveLength(1);
    expect(materialized.sql).not.toMatch(/\.c\d+\b|\*/);
    await client.query('CREATE TEMP TABLE saved_direct_read AS ' + materialized.sql);
    expect(
      await comparePostgresSql(client, baseline, 'SELECT * FROM pg_temp.saved_direct_read')
    ).toEqual(equal);
  });
});
