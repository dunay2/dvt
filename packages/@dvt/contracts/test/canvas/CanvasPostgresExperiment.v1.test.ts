/** The client identifies a model. Only the server chooses statements and pairs. */
import { describe, expect, it } from 'vitest';

import {
  MeasureCanvasPostgresVariantsSchema,
  PostgresExperimentAttemptSchema,
  postgresPreviewSequence,
} from '../../src/contracts/canvas/CanvasPostgresExperiment.v1.js';

const subject = {
  canvasId: 'flow',
  transformNodeId: 'join',
  draftRevision: '3',
  semanticPlanSha256: '1'.repeat(64),
  provenanceSha256: '2'.repeat(64),
  sqlSha256: '3'.repeat(64),
};
const input = { subject, requestId: 'f8a7deb0-8dad-4a5f-9bea-b1c99fe9bd7a', limit: 20 };

describe('bounded experiment protocol', () => {
  it('pins authority and protocol', () => {
    expect(MeasureCanvasPostgresVariantsSchema.parse(input)).toEqual(input);
    expect(postgresPreviewSequence.map((s) => s.variant).join('')).toBe('ABABBAABBA');
    expect(postgresPreviewSequence.map((s) => s.pair)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it.each([
    { sql: 'select 1' },
    { limit: 51 },
    { targetVolume: 0 },
    { limit: 1.5 },
    { subject: { ...subject, relationId: 'other' } },
    { subject: { ...subject, readableSqlSha256: subject.sqlSha256 } },
  ])('denies altered measurement %j', (delta) => {
    expect(MeasureCanvasPostgresVariantsSchema.safeParse({ ...input, ...delta }).success).toBe(
      false
    );
  });

  it('represents zero-valued measurements and rejects invented times on failures', () => {
    const failed = {
      pair: 1,
      variant: 'B',
      startedAt: '2026-12-20T08:00:00.000Z',
      endedAt: '2026-12-20T08:00:00.001Z',
      elapsedMs: 1,
      status: 'timeout',
    };
    expect(PostgresExperimentAttemptSchema.parse(failed)).toEqual(failed);
    expect(PostgresExperimentAttemptSchema.safeParse({ ...failed, executionMs: 0 }).success).toBe(
      false
    );
    const success = {
      ...failed,
      status: 'ok',
      rows: 0,
      truncated: false,
      planningMs: 0,
      executionMs: 0,
    };
    expect(PostgresExperimentAttemptSchema.parse(success)).toEqual(success);
    expect(
      PostgresExperimentAttemptSchema.safeParse({ ...success, keyValue: 'sensitive' }).success
    ).toBe(false);
  });
});
