/** Row grants cannot turn a diagnostic into arbitrary JSON. */
import { it, expect } from 'vitest';

import { DbtTestFailureSampleSchema } from '../../src/contracts/dbt-project/DbtTestFailureSample.v1.js';

const sample = {
  invocationId: '2ec888af-b6e2-4497-a020-a5bdb0a82af1',
  columns: ['order_id', 'amount', 'day', 'flag', 'quantity'],
  rows: [['9007199254740993', '-20.10', '2026-12-20', false, null]],
  truncated: false,
};
it('keeps exact decimal and bigint values, booleans, dates and nulls', () => {
  expect(DbtTestFailureSampleSchema.parse(sample)).toEqual(sample);
});
it.each([
  { rows: [] },
  { rows: [['2']] },
  { rows: [['1', 'oops', '2026-12-20', true, null]] },
  { columns: ['secret', 'amount', 'day', 'flag', 'quantity'] },
  { columns: ['order_id', 'amount', 'day', 'flag', 'order_id'] },
  { rows: Array(11).fill(sample.rows[0]) },
  { columns: Array(9).fill('col') },
  { location: 's3://internal/path' },
  { columns: ['a;drop'] },
])('rejects unexpected dimensions or payloads %j', (change) => {
  expect(DbtTestFailureSampleSchema.safeParse({ ...sample, ...change }).success).toBe(false);
});
