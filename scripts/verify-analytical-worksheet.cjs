/** Exercise fixed analytical SQL controls in the private proof lease before Chrome uses it. */
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { isDeepStrictEqual } = require('node:util');

async function controlBank() {
  const { tsImport } = await import('tsx/esm/api');
  const bank = await tsImport(
    '../apps/web/cypress/support/analyticalWorksheetControls.ts',
    pathToFileURL(__filename).href
  );
  return bank.worksheetControls;
}

function mutate(control, id, [search, replacement], expected) {
  const parts = control.sql.split(search);
  assert.equal(parts.length, 2, 'Expected exactly one mutation site for ' + id);
  return { id, sql: parts.join(replacement), columns: control.columns, expected };
}

// ROW_NUMBER can assign either tied row the first position. Both lose the third row.
function rowNumberTie([first, second]) {
  return [
    [first, [...second.slice(0, 3), '2']],
    [second, [...first.slice(0, 3), '2']],
  ];
}

const mutations = {
  Q03_zero_region: (c) => [
    mutate(
      c,
      'Q03_no_having',
      ['HAVING SUM(s.net_cents) > 0', ''],
      [[...c.expected, ['América', '24', '8', '56', '0']]]
    ),
  ],
  Q05_january_tie: (c) => [
    mutate(c, 'Q05_rank', ['DENSE_RANK()', 'RANK()'], [c.expected.slice(0, 2)]),
    mutate(c, 'Q05_row_number', ['DENSE_RANK()', 'ROW_NUMBER()'], rowNumberTie(c.expected)),
  ],
  Q09_zero_total: (c) => [
    mutate(c, 'Q09_unsafe', ['NULLIF(SUM(neto_cent) OVER (), 0)', 'SUM(neto_cent) OVER ()'], null),
  ],
  Q10_reversed_days: (c) => [
    mutate(
      c,
      'Q10_dates',
      ['anterior.order_key < s.order_key', 'anterior.day_key < s.day_key'],
      [[['1', '1006', '2025-01-03'], ...c.expected.slice(1)]]
    ),
  ],
  Q12_overlap: (c) => [
    mutate(
      c,
      'Q12_distinct',
      ['UNION ALL', 'UNION'],
      [c.expected.filter((_, index) => index % 2 === 0)]
    ),
  ],
  Q15_fifth_tie: (c) => [
    mutate(
      c,
      'Q15_desc',
      ['s.net_cents DESC, s.sales_line_key', 's.net_cents DESC, s.sales_line_key DESC'],
      [[...c.expected.slice(0, 4), ['38', '7300']]]
    ),
  ],
};

function mutationsFor(control) {
  return mutations[control.id]?.(control) ?? [];
}

async function requireDivisionByZero(pending) {
  await assert.rejects(pending, { code: '22012' });
}

async function values(client, example) {
  const result = await client.query({ text: example.sql, rowMode: 'array' });
  assert.deepEqual(
    result.fields.map((field) => field.name),
    example.columns,
    example.id + ' column names'
  );
  return result.rows.map((row) => row.map((cell) => (cell === null ? null : String(cell))));
}

async function checkMutation(client, mutant, positive) {
  if (mutant.id === 'Q09_unsafe') {
    await requireDivisionByZero(client.query(mutant.sql));
    return 'SQLSTATE 22012';
  }
  const rows = await values(client, mutant);
  assert.notDeepEqual(rows, positive, mutant.id + ' was not detected');
  assert.ok(
    mutant.expected.some((expected) => isDeepStrictEqual(rows, expected)),
    mutant.id + ' unexpected rows ' + JSON.stringify(rows)
  );
  return JSON.stringify(rows);
}

async function checkCase(client, control) {
  const rows = await values(client, control);
  assert.deepEqual(rows, control.expected, control.id + ' reference rows');
  console.log('[worksheet] ' + control.id + ' ' + JSON.stringify(rows));
  for (const mutant of mutationsFor(control)) {
    console.log('[worksheet] ' + mutant.id + ' ' + (await checkMutation(client, mutant, rows)));
  }
}

async function verifyAnalyticalWorksheet(client) {
  const controls = await controlBank();
  // This connection is owned by the fixture and closed immediately after verification.
  await client.query('SET default_transaction_read_only TO on');
  for (const control of controls) await checkCase(client, control);
}

module.exports = { controlBank, mutationsFor, requireDivisionByZero, verifyAnalyticalWorksheet };
