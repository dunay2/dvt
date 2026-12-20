/**
 * @ownedConcern Verify native dbt execution evidence for one admitted manifest resource.
 * @baseline ADR-0003: Execution Model Sovereignty
 * @decision Inspect only the current invocation's run results before completing its step.
 * @consequence Empty, skipped and mismatched executions cannot masquerade as a successful run.
 */
type DbtResourceResult = Readonly<{ unique_id: string; status: string; failures?: unknown }>;

export function assertDbtRunResult(results: readonly unknown[], uniqueId?: string): void {
  const resources = results.filter((entry) => !isProjectHook(entry));
  if (!resources.length || !resources.every(isAcceptedResource)) {
    throw new Error('DBT_STEP_RESULT_UNCONFIRMED');
  }
  if (uniqueId === undefined) return;
  if (findSingleResult(resources, uniqueId)) return;
  throw new Error('DBT_STEP_RESULT_UNCONFIRMED');
}

export function dbtTestFailureCount(
  results: readonly unknown[],
  uniqueId: string
): number | undefined {
  if (!uniqueId.startsWith('test.')) return undefined;
  const result = findSingleResult(
    results.filter((entry) => !isProjectHook(entry)),
    uniqueId
  );
  if (result?.status !== 'fail') return undefined;
  const count = result.failures;
  if (typeof count !== 'number') return undefined;
  return Number.isSafeInteger(count) && count >= 0 ? count : undefined;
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
    (entry.unique_id.startsWith('test.') && (entry.status === 'pass' || entry.status === 'warn'))
  );
}

function isResult(value: unknown): value is DbtResourceResult {
  const entry = value as Partial<DbtResourceResult> | null;
  return typeof entry?.unique_id === 'string' && typeof entry.status === 'string';
}
