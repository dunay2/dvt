/** Measure execution intervals, capacity and independently committed output rows. */
import { describe, expect, it } from 'vitest';

import { executeDvtPostgresServiceVertical } from '../support/dvtPostgresServiceFixture.js';
import { peakOverlap, publicationIntervals } from '../support/dvtPublicationActivityHistory.js';

const describeIfPg = process.env['DVT_PG_INTEGRATION'] === '1' ? describe : describe.skip;
const cases = [
  { title: 'three slots, two publications per Run', slots: [3], limits: [2], overlap: 2 },
  { title: 'three slots, sequential Run', slots: [3], limits: [1], overlap: 1 },
  { title: 'two processes with one slot each', slots: [1, 1], limits: [2], overlap: 2 },
  { title: 'one slot throttles a Run limited to two', slots: [1], limits: [2], overlap: 1 },
  { title: 'two independent sequential Runs', slots: [2], limits: [1, 1], overlap: 2 },
];

describeIfPg('PostgreSQL publication capacity', () => {
  it.each(cases)(
    '$title',
    async (example) => {
      const proof = await executeDvtPostgresServiceVertical({ ...example, outputCount: 3 });
      expect(proof.workers.map((worker) => worker.slots)).toEqual(example.slots);
      const intervals = proof.results.flatMap((result) => {
        const current = publicationIntervals(proof, result);
        expect(peakOverlap(current)).toEqual(Math.min(example.overlap, result.run.maxInFlight));
        expect(result.receipts).toHaveLength(3);
        expect(result.rows).toEqual(
          Array.from({ length: 3 }, () => [{ order_id: '7', status: 'ready' }])
        );
        return current;
      });
      expect(peakOverlap(intervals)).toBe(example.overlap);
      expect(new Set(intervals.map((entry) => entry.target)).size).toBe(intervals.length);
      for (const worker of proof.workers) {
        expect(
          peakOverlap(intervals.filter((entry) => entry.pid === worker.pid))
        ).toBeLessThanOrEqual(worker.slots);
      }
      process.stdout.write(
        'publication-proof ' + JSON.stringify({ workers: proof.workers, intervals }) + '\n'
      );
    },
    180_000
  );
});
