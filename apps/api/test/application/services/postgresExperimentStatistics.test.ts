import { randomUUID } from 'node:crypto';

import { postgresPreviewSequence } from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import {
  estimatePreview,
  previewVolumes,
  type TimedPreview,
} from '../../../src/application/services/postgresExperiment/statistics.js';

function sample(volume: number, contextSha256 = 'a'.repeat(64)): TimedPreview {
  return {
    id: randomUUID(),
    volume,
    contextSha256,
    attempts: postgresPreviewSequence.map(({ pair, variant }) => ({
      pair,
      variant,
      status: 'ok' as const,
      executionMs: pair === 0 ? 999 : volume + pair,
      elapsedMs: 1,
      startedAt: '',
      endedAt: '',
      planningMs: 0,
      rows: 1,
      truncated: false,
    })),
  };
}

describe('comparable Preview pairs', () => {
  it('excludes warmup, disjoint environments, lost pairs and extrapolations', () => {
    const low = sample(10),
      high = sample(30);
    const other = sample(20, 'b'.repeat(64));
    const history = [low, high, other];
    const forecast = estimatePreview(history, low.contextSha256, 20)!;
    expect(forecast.A).toEqual({ lower: 21.75, median: 22.5, upper: 23.25 });
    expect(forecast.A).toEqual(forecast.B);
    expect(forecast.evidence).toEqual([low.id, high.id]);
    expect(estimatePreview(history, low.contextSha256, 31)).toBeUndefined();
    expect(estimatePreview([low, other], low.contextSha256, 15)).toBeUndefined();
    expect(
      estimatePreview(
        [{ ...low, attempts: low.attempts.slice(0, -1) }, high],
        low.contextSha256,
        20
      )
    ).toBeUndefined();
  });
  it('counts failures without treating them as zero-duration successes', () => {
    const original = sample(10);
    const incomplete = original.attempts.slice(0, 5);
    const error = { ...original.attempts[5]!, status: 'timeout' as const };
    const failed = { ...original, attempts: [...incomplete, error] };
    const [group] = previewVolumes([
      failed,
      { ...original, attempts: [{ ...error, pair: 0, status: 'failed' }] },
    ]);
    expect(group).toMatchObject({
      pairs: 1,
      timeouts: 1,
      failures: 1,
      A: { median: 11 },
      B: { median: 11 },
    });
    expect(estimatePreview([failed], original.contextSha256, 10)).toBeUndefined();
  });
});
