/**
 * @file packages/@dvt/temporal-dbt-plugin/src/dbtCliProcess.ts
 * @ownedConcern Execute DBT CLI subprocess commands and availability probes
 * @baseline ADR-0003: Execution Model
 * @baseline ADR-0014: Run-Driven Adapter Model
 * @decision Keep process execution behind a DBT CLI command runner seam
 * @consequence Tests and future runner implementations can replace process execution cleanly
 * @version 1.0.0
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { DbtTestAssertionFailure } from './dbtCliFailures.js';
import type { DbtCliCommandRunner } from './dbtCliTypes.js';
import { assertDbtRunResult, dbtTestFailureCount } from './dbtRunResult.js';

const execFileAsync = promisify(execFile);
const DBT_CLI_MAX_BUFFER_BYTES = 10 * 1024 * 1024;

export const runDbtCommand: DbtCliCommandRunner = async (dbtBin, args, options) => {
  // The project's normal cleanup also removes these invocation-local artifacts.
  const target = await mkdtemp(join(options.cwd, '.dvt-run-'));
  const result = await executeDbtProcess(
    dbtBin,
    [...args, '--target-path', target, '--write-json'],
    options
  ).catch(async (error: unknown) => {
    if (isDbtHandledError(error) && options.expectedUniqueId !== undefined) {
      const count = dbtTestFailureCount(
        await readDbtInvocationResults(target),
        options.expectedUniqueId
      );
      if (count !== undefined) throw new DbtTestAssertionFailure(count);
    }
    throw error;
  });
  assertDbtRunResult(await readDbtInvocationResults(target), options.expectedUniqueId);
  return result;
};

async function readDbtInvocationResults(target: string): Promise<readonly unknown[]> {
  try {
    const bytes = await readFile(join(target, 'run_results.json'), 'utf8');
    const artifact = JSON.parse(bytes) as { results?: unknown } | null;
    return Array.isArray(artifact?.results) ? artifact.results : [];
  } catch {
    return [];
  }
}

function isDbtHandledError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 1;
}

const executeDbtProcess: DbtCliCommandRunner = async (dbtBin, args, options) => {
  const execution = execFileAsync(dbtBin, [...args], {
    cwd: options.cwd,
    encoding: 'utf8',
    maxBuffer: DBT_CLI_MAX_BUFFER_BYTES,
    ...(options.env === undefined ? {} : { env: { ...process.env, ...options.env } }),
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });

  const closed = new Promise<void>((resolve) => {
    execution.child.once('close', () => resolve());
  });

  try {
    const result = await execution;
    return {
      stdout: result.stdout,
      stderr: result.stderr,
    };
  } finally {
    await closed;
  }
};

export async function assertDbtCliAvailable(
  dbtBin: string,
  runCommand: DbtCliCommandRunner = executeDbtProcess
): Promise<void> {
  await runCommand(dbtBin, ['--version'], { cwd: process.cwd() });
}
