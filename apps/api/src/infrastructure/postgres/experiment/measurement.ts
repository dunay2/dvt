/** Translate an explicit instrumented page execution into a single redacted Preview attempt. */
import { performance } from 'node:perf_hooks';

import { POSTGRES_PREVIEW_PROTOCOL, type PostgresExperimentAttempt } from '@dvt/contracts';
import type { Client } from 'pg';
import { z } from 'zod';

import type { PreviewMeasurementInput } from '../../../application/ports/canvasPostgresExperiment.js';

const measured = z.object({
  'QUERY PLAN': z.tuple([
    z.object({
      Plan: z.object({
        'Actual Rows': z.number().int().nonnegative(),
        'Actual Loops': z.literal(1),
      }),
      'Execution Time': z.number().nonnegative(),
      'Planning Time': z.number().nonnegative(),
    }),
  ]),
});

export function failureOutcome(error: unknown): 'failed' | 'timeout' {
  return error instanceof MeasurementTimeout ||
    (typeof error === 'object' && error !== null && 'code' in error && error.code === '57014')
    ? 'timeout'
    : 'failed';
}
export class MeasurementTimeout extends Error {}

export async function measurePage(
  client: Pick<Client, 'query'>,
  input: PreviewMeasurementInput,
  step: Pick<PostgresExperimentAttempt, 'pair' | 'variant'>
): Promise<PostgresExperimentAttempt> {
  const { limit, variants } = input;
  const sql = POSTGRES_PREVIEW_PROTOCOL.instrumentation + ' ' + variants[step.variant].statement;
  const startedAt = new Date().toISOString();
  const start = performance.now();
  function timing(): Pick<PostgresExperimentAttempt, 'startedAt' | 'endedAt' | 'elapsedMs'> {
    return { startedAt, endedAt: new Date().toISOString(), elapsedMs: performance.now() - start };
  }
  try {
    const result = await client.query(sql, [limit + 1]);
    const [report] = measured.parse(result.rows[0])['QUERY PLAN'];
    const count = report.Plan['Actual Rows'];
    if (count > limit + 1) throw new Error('Unbounded Preview measurement.');
    return {
      ...step,
      ...timing(),
      status: 'ok',
      rows: Math.min(count, limit),
      truncated: count > limit,
      planningMs: report['Planning Time'],
      executionMs: report['Execution Time'],
    };
  } catch (error) {
    return { ...step, ...timing(), status: failureOutcome(error) };
  }
}
