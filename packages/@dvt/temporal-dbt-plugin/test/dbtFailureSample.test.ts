/** Prove identification of the single opted-in native audit relation. */
import { expect, it } from 'vitest';

import { resolveFailureSampleRequest } from '../src/diagnostics/dbtFailureSample.js';

const metadata = { invocation_id: '2ec888af-b6e2-4497-a020-a5bdb0a82af1' };
const unique_id = 'test.raven_probe.orders_accepted';
const relation_name = '"warehouse"."probe_dbt_test__audit"."orders_accepted"';
const row = { unique_id, relation_name, status: 'fail', failures: 1 };
const artifact = { metadata, results: [row] };
const config = {
  store_failures: true,
  store_failures_as: 'table',
  schema: 'dbt_test__audit',
  meta: { raven_sample_columns: ['order_id', 'amount'] },
};
const testNode = {
  unique_id,
  resource_type: 'test',
  schema: 'probe_dbt_test__audit',
  database: 'warehouse',
  alias: 'orders_accepted',
  relation_name,
  config,
};
const manifest = { metadata, nodes: { [unique_id]: testNode } };

it('uses only structured identifiers from the matching invocation', () => {
  expect(resolveFailureSampleRequest(artifact, manifest, unique_id)).toEqual({
    schema: testNode.schema,
    relation: testNode.alias,
    database: testNode.database,
    columns: ['order_id', 'amount'],
    invocationId: metadata.invocation_id,
  });
});
it.each([
  { store_failures: false },
  { store_failures_as: 'view' },
  { schema: 'public' },
  { meta: {} },
  { meta: { raven_sample_columns: ['password'] } },
  { meta: { raven_sample_columns: ['order_id', 'order_id'] } },
  { meta: { raven_sample_columns: ['a.b'] } },
  { meta: { raven_sample_columns: ['_raven_invocation_id'] } },
])('does not sample an unsafe test configuration %j', (change) => {
  const node = { ...testNode, config: { ...config, ...change } };
  expect(
    resolveFailureSampleRequest(artifact, { metadata, nodes: { [unique_id]: node } }, unique_id)
  ).toBeUndefined();
});
it.each([
  { metadata: {} },
  { results: [row, row] },
  { results: [{ ...row, status: 'pass' }] },
  { results: [{ ...row, relation_name: '"other"' }] },
  { results: [{ ...row, unique_id: 'test.another' }] },
])('does not confuse other results with this test %j', (change) => {
  expect(
    resolveFailureSampleRequest({ ...artifact, ...change }, manifest, unique_id)
  ).toBeUndefined();
});
it.each([
  { metadata: { invocation_id: '2ec888af-b6e2-4497-a020-a5bdb0a82af2' } },
  { nodes: { [unique_id]: { ...testNode, alias: 'x" y' } } },
  { nodes: { [unique_id]: { ...testNode, resource_type: 'model' } } },
])('rejects a stale or substituted manifest %j', (change) => {
  expect(
    resolveFailureSampleRequest(artifact, { ...manifest, ...change }, unique_id)
  ).toBeUndefined();
});
