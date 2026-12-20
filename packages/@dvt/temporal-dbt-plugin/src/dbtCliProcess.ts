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
import { confirmDbtMetadataCommand } from './dbtCommandReceipt.js';
import { assertDbtRunResult, dbtTestFailureCount } from './dbtRunResult.js';
import { readFailureSampleRequest } from './diagnostics/dbtFailureSample.js';
import { streamDbtEvents } from './diagnostics/streamDbtEvents.js';

const execFileAsync = promisify(execFile);
const DBT_CLI_MAX_BUFFER_BYTES = 10 * 1024 * 1024;

function diagnosticFlags(args: readonly string[]): string[] {
  const extra = args.includes('--no-print') ? [] : ['--log-level-file', 'none', '--no-print'];
  return ['--log-format', 'json', '--no-use-colors', ...extra];
}

export const runDbtCommand: DbtCliCommandRunner = async (dbtBin, args, options) => {
  // The project's normal cleanup also removes these invocation-local artifacts.
  const target = await mkdtemp(join(options.cwd, '.dvt-run-'));
  const format = options.diagnostics ? diagnosticFlags(args) : [];
  const [command] = args;
  const result = await executeDbtProcess(
    dbtBin,
    [...args, ...format, '--target-path', target, '--write-json'],
    options
  ).catch((error: unknown) => handleCommandFailure(error, { command, target, options }));
  if (command === 'docs' || command === 'source') {
    await confirmDbtMetadataCommand(command, target, options);
    return result;
  }
  const { results } = await readDbtInvocationResults(target, options);
  assertDbtRunResult(results, options.expectedUniqueId);
  return result;
};

async function handleCommandFailure(
  error: unknown,
  {
    command,
    target,
    options,
  }: Readonly<{
    command: string | undefined;
    target: string;
    options: Parameters<DbtCliCommandRunner>[2];
  }>
): Promise<never> {
  if (command === 'source') {
    if (isDbtHandledError(error)) await confirmDbtMetadataCommand(command, target, options);
  } else if (command !== 'docs') await classifyDbtFailure(error, target, options);
  throw error;
}

async function classifyDbtFailure(
  error: unknown,
  target: string,
  options: Parameters<DbtCliCommandRunner>[2]
): Promise<void> {
  const { artifact, results } = await readDbtInvocationResults(target, options);
  const id = options.expectedUniqueId;
  if (!isDbtHandledError(error) || id === undefined) return;
  const count = dbtTestFailureCount(results, id);
  if (count === undefined) return;
  if (options.diagnostics && id.startsWith('test.'))
    options.diagnostics.failureTable = await readFailureSampleRequest(target, artifact, id);
  throw new DbtTestAssertionFailure(count);
}

async function readDbtInvocationResults(
  target: string,
  options: Parameters<DbtCliCommandRunner>[2]
): Promise<{ artifact?: unknown; results: readonly unknown[] }> {
  try {
    const bytes = await readFile(join(target, 'run_results.json'), 'utf8');
    const artifact = JSON.parse(bytes) as { results?: unknown } | null;
    const capture = options.diagnostics;
    capture?.observe(() => capture.record(artifact, options.expectedUniqueId));
    return { artifact, results: Array.isArray(artifact?.results) ? artifact.results : [] };
  } catch {
    return { results: [] };
  }
}

function isDbtHandledError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 1;
}

const executeDbtProcess: DbtCliCommandRunner = async (dbtBin, args, options) => {
  if (options.diagnostics) {
    await streamDbtEvents(dbtBin, args, options, options.diagnostics);
    return { stdout: '', stderr: '' };
  }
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
