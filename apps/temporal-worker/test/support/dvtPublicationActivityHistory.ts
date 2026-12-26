/** Connect Temporal's scheduled activity to its worker and the PostgreSQL receipt. */
import { expect } from 'vitest';

import type { executeDvtPostgresServiceVertical } from './dvtPostgresServiceFixture.js';

type Proof = Awaited<ReturnType<typeof executeDvtPostgresServiceVertical>>;
type Result = Proof['results'][number];
type Event = NonNullable<Result['history']['events']>[number];

function timestamp(event: Event): number {
  const value = event.eventTime;
  if (!value?.seconds) throw new Error('Temporal event has no timestamp');
  return Number(value.seconds) * 1000 + (value.nanos ?? 0) / 1e6;
}

type Step = { runId: string; stepId: string; queue: string | null | undefined };
type Interval = Step & {
  from: number;
  until: number;
  pid: number;
  worker: string;
  attempt: number;
  target: string;
};

type Scheduled = NonNullable<Event['activityTaskScheduledEventAttributes']>;

function readActivityInput(scheduled: Scheduled): unknown {
  const payload = scheduled.input!.payloads![0]!;
  expect(Buffer.from(payload.metadata!['encoding']!).toString()).toBe('json/plain');
  return JSON.parse(Buffer.from(payload.data!).toString());
}

export function readStep(event: Event): Step {
  const scheduled = event.activityTaskScheduledEventAttributes!;
  const input = readActivityInput(scheduled) as {
    ctx: { runId: string };
    step: { stepId: string };
  };
  return { runId: input.ctx.runId, stepId: input.step.stepId, queue: scheduled.taskQueue?.name };
}

function interval(proof: Proof, result: Result, scheduled: Event): Interval {
  const step = readStep(scheduled);
  const related = result.history.events!.filter((event) => {
    const attributes =
      event.activityTaskStartedEventAttributes ?? event.activityTaskCompletedEventAttributes;
    return attributes?.scheduledEventId?.toString() === scheduled.eventId!.toString();
  });
  const [start, end] = related;
  expect(related).toHaveLength(2);
  const activity = start!.activityTaskStartedEventAttributes!;
  expect(end!.activityTaskCompletedEventAttributes?.startedEventId?.toString()).toBe(
    start!.eventId!.toString()
  );
  expect(activity.attempt).toBe(1);
  const worker = proof.workers.find((item) => item.identity === activity.identity);
  const receipt = result.receipts.find((item) => item.publication.nodeId === step.stepId);
  expect(step.runId).toBe(result.run.runId);
  expect(step.queue).toBe(proof.queue);
  expect(worker?.pid).toBeGreaterThan(0);
  expect(receipt?.publication.outcome).toBe('created');
  const from = timestamp(start!);
  const until = timestamp(end!);
  expect(until).toBeGreaterThan(from);
  return {
    ...step,
    from,
    until,
    pid: worker!.pid!,
    worker: worker!.identity,
    attempt: activity.attempt!,
    target: receipt!.target.relation,
  };
}

export function publicationIntervals(proof: Proof, result: Result): Interval[] {
  const scheduled = result.history.events!.filter(
    (event) => event.activityTaskScheduledEventAttributes?.activityType?.name === 'executeStep'
  );
  const intervals = scheduled.map((event) => interval(proof, result, event));
  const bound = result.run.maxInFlight;
  for (const later of scheduled.slice(bound)) {
    const earlier = new Set(
      scheduled.slice(0, scheduled.indexOf(later)).map((event) => event.eventId!.toString())
    );
    const completed = result.history.events!.filter(
      (event) =>
        Number(event.eventId) < Number(later.eventId) &&
        earlier.has(event.activityTaskCompletedEventAttributes?.scheduledEventId?.toString() ?? '')
    );
    expect(completed.length).toBeGreaterThanOrEqual(earlier.size - bound + 1);
  }
  expect(intervals.map((item) => item.stepId)).toEqual(
    result.run.publications.map(({ stepId }) => stepId)
  );
  expect(intervals.map((item) => item.target)).toEqual(
    result.run.publications.map(({ relation }) => relation)
  );
  return intervals;
}

export function peakOverlap(intervals: readonly Interval[]): number {
  return Math.max(
    ...intervals.map(
      ({ from }) => intervals.filter((item) => item.from <= from && from < item.until).length
    )
  );
}
