import { describe, expect, it } from 'vitest';
import type { WorkspaceSqlExecution } from '@dvt/contracts';
import { buildSqlWorksheetTestExecution } from './sqlWorksheet.test-fixtures';
import { summarizeSqlWorksheetExecutions } from './sqlWorksheetExecutionMetrics';

function completed(durationMs: number): WorkspaceSqlExecution {
  return { ...buildSqlWorksheetTestExecution(), durationMs };
}

function failed(durationMs: number): WorkspaceSqlExecution {
  return {
    ...completed(durationMs),
    status: 'failed',
    rowCount: 0,
    truncated: false,
    columns: [],
    error: { code: 'query_timeout', message: 'Query timed out' },
  };
}

describe('SQL worksheet execution metrics', () => {
  it('counts failures and uses only completed executions for durations', () => {
    const metrics = summarizeSqlWorksheetExecutions([completed(15), failed(999), completed(40)]);
    expect(metrics).toMatchObject({ count: 3, failed: 1, medianMs: 27.5, maximumMs: 40 });
    expect(metrics.slowest.map(({ durationMs }) => durationMs)).toEqual([40, 15]);
  });

  it('uses the middle successful duration and shows at most the five slowest', () => {
    const executions = [15, 99, 60, 30, 45, 80, 2].map(completed);
    const metrics = summarizeSqlWorksheetExecutions(executions);
    expect(metrics.medianMs).toBe(45);
    expect(metrics.slowest.map(({ durationMs }) => durationMs)).toEqual([99, 80, 60, 45, 30]);
    expect(executions[0]?.durationMs).toBe(15);
  });

  it('distinguishes absent successful durations from a zero-duration completion', () => {
    expect(summarizeSqlWorksheetExecutions([failed(20)])).toEqual({
      count: 1,
      failed: 1,
      medianMs: null,
      maximumMs: null,
      slowest: [],
    });
    expect(summarizeSqlWorksheetExecutions([completed(0)])).toMatchObject({
      medianMs: 0,
      maximumMs: 0,
    });
  });
});
