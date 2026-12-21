/** Regression proof for the discrimination rules run inside the analytical PostgreSQL lease. */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  controlBank,
  mutationsFor,
  requireDivisionByZero,
} = require('./verify-analytical-worksheet.cjs');

test('only the authorized Q11 demo result may be empty, with the original schema', async () => {
  const controls = await controlBank();
  const empty = controls.filter((row) => row.expected.length === 0);
  assert.deepEqual(
    empty.map((row) => row.id),
    ['Q11_demo']
  );
  assert.deepEqual(empty[0].columns, ['customer_id']);
  assert.deepEqual(controls.find((row) => row.id === 'Q11').expected, [['7']]);
  assert.equal(new Set(controls.map((row) => row.id)).size, controls.length);
});

test('each mutation changes the intended SQL and fails on text drift', async () => {
  const controls = await controlBank();
  const mutants = controls.flatMap(mutationsFor);
  assert.deepEqual(mutants.map((m) => m.id).sort(), [
    'Q03_no_having',
    'Q05_rank',
    'Q05_row_number',
    'Q09_unsafe',
    'Q10_dates',
    'Q12_distinct',
    'Q15_desc',
  ]);
  for (const control of controls) {
    const mutations = mutationsFor(control);
    for (const mutation of mutations) assert.notEqual(mutation.sql, control.sql);
    if (mutations.length > 0)
      assert.throws(() => mutationsFor({ ...control, sql: 'SELECT 1' }), /expected exactly/i);
  }
});

test('a successful query, syntax error or transport failure cannot prove division by zero', async () => {
  await assert.rejects(requireDivisionByZero(Promise.resolve([])));
  for (const code of ['42601', '42501', 'ECONNRESET']) {
    await assert.rejects(
      requireDivisionByZero(Promise.reject(Object.assign(new Error('unexpected'), { code })))
    );
  }
  await requireDivisionByZero(
    Promise.reject(Object.assign(new Error('division'), { code: '22012' }))
  );
});
