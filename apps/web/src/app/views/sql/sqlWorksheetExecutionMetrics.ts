import type { WorkspaceSqlExecution } from '@dvt/contracts';

type SqlWorksheetExecutionMetrics = Readonly<{
  count: number;
  failed: number;
  medianMs: number | null;
  maximumMs: number | null;
  slowest: readonly WorkspaceSqlExecution[];
}>;

function medianDuration(sorted: readonly WorkspaceSqlExecution[]): number | null {
  if (sorted.length === 0) return null;
  const lower = sorted[Math.floor((sorted.length - 1) / 2)]!.durationMs;
  const upper = sorted[Math.floor(sorted.length / 2)]!.durationMs;
  return lower + (upper - lower) / 2;
}

export function summarizeSqlWorksheetExecutions(
  executions: readonly WorkspaceSqlExecution[]
): SqlWorksheetExecutionMetrics {
  const completed = executions
    .filter((execution) => execution.status === 'succeeded')
    .sort((left, right) => right.durationMs - left.durationMs);
  return {
    count: executions.length,
    failed: executions.length - completed.length,
    medianMs: medianDuration(completed),
    maximumMs: completed[0]?.durationMs ?? null,
    slowest: completed.slice(0, 5),
  };
}
