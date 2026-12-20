/**
 * @file packages/@dvt/temporal-dbt-plugin/src/dbtCliFailures.ts
 * @ownedConcern Classify DBT CLI and bundle failures into stable step results
 * @baseline ADR-0003: Execution Model
 * @baseline ADR-0014: Run-Driven Adapter Model
 * @decision Keep DBT process failure mapping separate from runner orchestration
 * @consequence The DBT runner can remain a thin coordinator while preserving stable failure codes
 * @version 1.0.0
 */
import type { StepResult } from '@dvt/adapter-temporal';

export class DbtTestAssertionFailure extends Error {
  static readonly reason = 'DBT_TEST_ASSERTION_FAILED';

  constructor(count: number) {
    super(`dbt test failure count: ${count}`);
  }
}

export class DbtProcessExit extends Error {
  constructor(readonly code: number | null) {
    super('DBT_CLI_EXIT_NON_ZERO');
  }
}

interface DbtCliProcessError extends Error {
  readonly code?: unknown;
  readonly stdout: string;
  readonly stderr: string;
}

export function buildFailedStepResult(
  stepId: string,
  failureReason: string,
  error?: string
): StepResult {
  return {
    stepId,
    status: 'FAILED',
    failureReason,
    ...(error === undefined ? {} : { error }),
  };
}

export function classifyDbtCliFailure(error: unknown): string {
  if (error instanceof DbtTestAssertionFailure) {
    return DbtTestAssertionFailure.reason;
  }

  if (isMissingBinaryError(error)) {
    return 'DBT_CLI_NOT_FOUND';
  }

  if (error instanceof DbtProcessExit || isNonZeroExitError(error)) {
    return 'DBT_CLI_EXIT_NON_ZERO';
  }

  const message = toErrorMessage(error);
  if (message === 'DBT_STEP_RESULT_UNCONFIRMED' || isDbtDiagnosticCode(message)) {
    return message;
  }

  return 'DBT_CLI_EXECUTION_FAILED';
}

export function toDbtCliFailureMessage(failureReason: string, error: unknown): string {
  if (error instanceof DbtTestAssertionFailure) {
    return error.message;
  }

  if (failureReason === 'DBT_STEP_RESULT_UNCONFIRMED') {
    return 'dbt did not confirm execution of the selected resource.';
  }
  if (failureReason === 'DBT_SOURCE_EXPIRED') return 'The source exceeds its configured age limit.';
  if (failureReason === 'DBT_CATALOG_MISSING')
    return 'dbt did not confirm the physical model in this catalog. Check the target or build the model first.';
  if (failureReason === 'DBT_CLI_NOT_FOUND') {
    return 'DBT CLI executable is unavailable.';
  }
  if (isDbtDiagnosticCode(failureReason)) {
    return failureReason;
  }
  return 'DBT CLI execution failed.';
}

function isDbtDiagnosticCode(reason: string): boolean {
  switch (reason) {
    case 'DBT_SOURCE_EXPIRED':
    case 'DBT_CATALOG_MISSING':
    case 'DBT_STEP_SELECTOR_INVALID':
    case 'DBT_PROJECT_DIRECTORY_NOT_FOUND':
      return true;
    default:
      return reason.startsWith('DBT_CLI_STEP_KIND_UNSUPPORTED:');
  }
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return 'Unknown dbt plugin error';
}

function isMissingBinaryError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (readErrorCode(error) === 'ENOENT' || error.message.includes('ENOENT'))
  );
}

function isNonZeroExitError(error: unknown): error is DbtCliProcessError {
  return isExecFileErrorWithOutput(error) && readErrorCode(error) !== 'ENOENT';
}

function isExecFileErrorWithOutput(error: unknown): error is DbtCliProcessError {
  return (
    error instanceof Error &&
    'stdout' in error &&
    'stderr' in error &&
    typeof (error as { stdout?: unknown }).stdout === 'string' &&
    typeof (error as { stderr?: unknown }).stderr === 'string'
  );
}

function readErrorCode(error: Error): unknown {
  return (error as Error & { code?: unknown }).code;
}
