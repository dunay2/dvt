/**
 * @ownedConcern Verify native dbt execution evidence for one admitted manifest resource.
 * @baseline ADR-0003: Execution Model Sovereignty
 * @decision Inspect only the current invocation's run results before completing its step.
 * @consequence Empty, skipped and mismatched executions cannot masquerade as a successful run.
 */
import { DbtObservedResultSchema, isDbtUnitTestId } from '@dvt/contracts';

function isTest(id: string): boolean {
  return id.startsWith('test.') || isDbtUnitTestId(id);
}

type DbtResourceResult = Readonly<{ unique_id: string; status: string; failures?: unknown }>;

export function assertDbtRunResult(results: readonly unknown[], uniqueId?: string): void {
  const resources = results.filter((entry) => !isProjectHook(entry));
  if (!resources.length || !resources.every(isAcceptedResource)) {
    throw new Error('DBT_STEP_RESULT_UNCONFIRMED');
  }
  if (uniqueId !== undefined && !findSingleResult(resources, uniqueId))
    throw new Error('DBT_STEP_RESULT_UNCONFIRMED');
}

export function dbtTestFailureCount(
  results: readonly unknown[],
  uniqueId: string
): number | undefined {
  if (!isTest(uniqueId)) return undefined;
  const result = findSingleResult(
    results.filter((entry) => !isProjectHook(entry)),
    uniqueId
  );
  if (result?.status !== 'fail') return undefined;
  return DbtObservedResultSchema.shape.failures.safeParse(result.failures).data;
}

function findSingleResult(
  results: readonly unknown[],
  uniqueId: string
): DbtResourceResult | undefined {
  if (results.length !== 1) return undefined;
  const [result] = results;
  return isResult(result) && result.unique_id === uniqueId ? result : undefined;
}

function isProjectHook(entry: unknown): boolean {
  return isResult(entry) && entry.unique_id.startsWith('operation.') && entry.status === 'success';
}

function isAcceptedResource(entry: unknown): entry is DbtResourceResult {
  if (!isResult(entry)) return false;
  return (
    entry.status === 'success' ||
    (isTest(entry.unique_id) && ['pass', 'warn'].includes(entry.status))
  );
}

function isResult(value: unknown): value is DbtResourceResult {
  const entry = value as Partial<DbtResourceResult> | null;
  return typeof entry?.unique_id === 'string' && typeof entry.status === 'string';
}
