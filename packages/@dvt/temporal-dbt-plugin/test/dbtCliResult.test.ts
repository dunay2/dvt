/** Prove a successful dbt process attests the exact resource from this invocation. */
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { DbtTestAssertionFailure, classifyDbtCliFailure } from '../src/dbtCliFailures.js';
import { runDbtCommand } from '../src/dbtCliProcess.js';

const uniqueId = 'model.analytics.orders';
const accepted = { unique_id: uniqueId, status: 'success' };
const testId = 'test.analytics.positive_orders';
const failed = { unique_id: testId, status: 'fail', failures: 7 };
let cwd: string;

beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), 'dvt-dbt-result-'));
  await mkdir(join(cwd, 'target'));
  await writeFile(join(cwd, 'target', 'run_results.json'), JSON.stringify({ results: [accepted] }));
});
afterEach(() => rm(cwd, { recursive: true, force: true }));

function runWithResults(
  results?: unknown,
  expectation: { expectedUniqueId?: string } = { expectedUniqueId: uniqueId },
  exitCode = 0
): ReturnType<typeof runDbtCommand> {
  const program = `
    const args = process.argv.slice(1);
    const target = args[args.indexOf('--target-path') + 1];
    if (target && process.env.RESULTS) {
      require('fs').writeFileSync(require('path').join(target, 'run_results.json'), process.env.RESULTS);
    }
    process.exitCode = Number(process.env.EXIT_CODE);
  `;
  return runDbtCommand(process.execPath, ['-e', program, '--'], {
    cwd,
    ...expectation,
    env: {
      RESULTS: results === undefined ? '' : JSON.stringify({ results }),
      EXIT_CODE: String(exitCode),
    },
  });
}

it('requires a receipt for the selected unit test and recovers its native failures', async () => {
  const id = 'unit_test.analytics.orders.cents_from_price';
  const unit = { unique_id: id, status: 'pass', failures: 0 };
  const expected = { expectedUniqueId: id };
  await runWithResults([unit], expected);
  await expect(
    runWithResults([{ ...unit, status: 'fail', failures: 1 }], expected, 1)
  ).rejects.toThrow(/^dbt test failure count: 1$/u);
  await expect(runWithResults([unit, accepted], expected)).rejects.toThrow(
    'DBT_STEP_RESULT_UNCONFIRMED'
  );
  await expect(runWithResults([unit], { expectedUniqueId: testId })).rejects.toThrow(
    'DBT_STEP_RESULT_UNCONFIRMED'
  );
});

it('accepts the model and native project hooks from the same invocation', async () => {
  await expect(
    runWithResults([{ unique_id: 'operation.analytics.start', status: 'success' }, accepted])
  ).resolves.toBeDefined();
});

it('accepts a nonempty legacy selection and rejects an empty one', async () => {
  await expect(
    runWithResults([accepted, { unique_id: 'model.analytics.other', status: 'success' }], {})
  ).resolves.toBeDefined();
  await expect(runWithResults([], {})).rejects.toThrow('DBT_STEP_RESULT_UNCONFIRMED');
});

it.each([
  ['missing fresh artifact', undefined],
  ['empty selection', []],
  ['another model', [{ ...accepted, unique_id: 'model.analytics.other' }]],
  ['unintended sibling', [accepted, { ...accepted, unique_id: 'model.analytics.other' }]],
  ['skipped resource', [{ ...accepted, status: 'skipped' }]],
  ['arbitrary payload', [null]],
])('rejects a zero exit with %s', async (_reason, results) => {
  await expect(runWithResults(results)).rejects.toThrow('DBT_STEP_RESULT_UNCONFIRMED');
});

it('retains the confirmed failure count without retaining the native message', async () => {
  const result = runWithResults(
    [{ ...failed, message: 'private dbt payload' }],
    { expectedUniqueId: testId },
    1
  );
  await expect(result).rejects.toBeInstanceOf(DbtTestAssertionFailure);
  await expect(result).rejects.toThrow(/^dbt test failure count: 7$/u);
});

it.each([
  ['missing fresh artifact', undefined, testId, 1],
  ['another test', [{ ...failed, unique_id: 'test.analytics.other' }], testId, 1],
  ['an unexpected sibling', [failed, accepted], testId, 1],
  ['a dbt execution error', [{ ...failed, status: 'error' }], testId, 1],
  ['invalid failure count', [{ ...failed, failures: -1 }], testId, 1],
  ['an unknown selector', [failed], undefined, 1],
  ['an unhandled exit', [failed], testId, 2],
])('keeps the original nonzero exit for %s', async (_reason, results, expectedUniqueId, code) => {
  const result = runWithResults(results, expectedUniqueId ? { expectedUniqueId } : {}, code);
  await expect(result).rejects.toHaveProperty('code', code);
  await result.catch((error: unknown) =>
    expect(classifyDbtCliFailure(error)).toBe('DBT_CLI_EXIT_NON_ZERO')
  );
});
