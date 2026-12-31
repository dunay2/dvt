/** Validate terminal events and the PostgreSQL tables across dependent Run attempts. */
import { describe, expect, it } from 'vitest';

import {
  confirmed,
  observe,
  withDependentPublication,
  type Scenario,
} from '../support/dvtDependentPublication.js';
import type { Handle } from '../support/dvtPostgresServiceFixture.js';
import { readStep } from '../support/dvtPublicationActivityHistory.js';
import { startPublicationWorkers } from '../support/dvtPublicationWorkers.js';
import { waitForAsync } from '../support/workerLifecycleBarriers.js';

const describeIfPg = process.env['DVT_PG_INTEGRATION'] === '1' ? describe : describe.skip;
const timeout = 180000;

async function failTf({ fixture, tf, start }: Scenario): Promise<Handle> {
  await fixture.postgres.query('ALTER TABLE public.' + tf.name + ' DROP COLUMN status');
  const handle = await start();
  expect(await handle.result()).toMatchObject({ status: 'FAILED' });
  return handle;
}

async function cancelTf({ tf, start }: Scenario): Promise<Handle> {
  const handle = await tf.withReaders(1, start, async (active) => {
    await active.cancel();
    await waitForAsync(async () => {
      const history = await active.fetchHistory();
      const request = history.events!.find(
        (event) => event.activityTaskCancelRequestedEventAttributes != null
      );
      if (!request?.eventTime) return false;
      const { raw } = await active.describe();
      const heartbeat = raw.pendingActivities?.find(
        (item) => item.activityType?.name === 'executeStep'
      )?.lastHeartbeatTime;
      return heartbeat != null && Number(heartbeat.seconds) > Number(request.eventTime.seconds);
    }, 15000);
  });
  await expect(handle.result()).rejects.toMatchObject({ cause: { name: 'CancelledFailure' } });
  return handle;
}

async function failOrCancel(scenario: Scenario, mode: 'fail' | 'cancel'): Promise<void> {
  const { fixture, tf, previous, run } = scenario;
  const [gc, tenerife, total] = run.publications;
  const yesterday = await observe(fixture, total!.relation);
  expect(yesterday).toHaveLength(total!.sourceSchemas.length);
  const oldTf = await observe(fixture, tenerife!.relation);
  await fixture.postgres.query('UPDATE public.' + tf.name + " SET status = 'new'");
  const worker = await startPublicationWorkers(fixture, [1]);
  try {
    const handle = mode === 'fail' ? await failTf(scenario) : await cancelTf(scenario);
    const { events, receipts } = await confirmed(
      fixture,
      handle,
      mode === 'fail' ? 'RunFailed' : 'RunCancelled'
    );
    expect(
      events.filter((event) => event.eventType === 'StepStarted').map((event) => event.stepId)
    ).toEqual(['gc', 'tf']);
    expect(receipts.map((item) => item.publication.nodeId)).toEqual(['gc']);
    expect(receipts[0]!.publication.predecessorToken).toBe(previous[0]!.publication.token);
    const published = await observe(fixture, gc!.relation);
    expect(published[0]!.marker).toContain(receipts[0]!.publication.token);
    expect(await observe(fixture, tenerife!.relation)).toEqual(oldTf);
    expect(await observe(fixture, total!.relation)).toEqual(yesterday);
  } finally {
    await worker.stop();
  }
}

type Interrupted = {
  scenario: Scenario;
  handle: Handle;
  committed: Awaited<ReturnType<typeof observe>>;
};

async function interrupt(
  scenario: Scenario,
  check: (input: Interrupted) => Promise<void>
): Promise<void> {
  const { fixture, tf, previous, run, start } = scenario;
  const target = run.publications[1]!.relation;
  await fixture.postgres.query('UPDATE public.' + tf.name + " SET status = 'today'");
  const interrupted = await startPublicationWorkers(fixture, [1], 'interrupt');
  try {
    const handle = await start();
    expect(await interrupted.waitForExit()).toEqual(81);
    const committed = await observe(fixture, target);
    expect(committed[0]!.marker).not.toContain(previous[1]!.publication.token);
    expect(committed[0]!.status).toBe('today');
    await check({ scenario, handle, committed });
  } finally {
    await interrupted.stop();
  }
}

async function replacement(
  { scenario, handle }: Interrupted,
  terminal: 'RunFailed' | 'RunCompleted'
): Promise<Awaited<ReturnType<typeof confirmed>>> {
  const worker = await startPublicationWorkers(scenario.fixture, [1], 'recovery');
  try {
    const { status } = await handle.result();
    expect(status).toEqual(terminal === 'RunFailed' ? 'FAILED' : 'COMPLETED');
    const history = await handle.fetchHistory();
    const scheduled = history.events!.find(
      (event) =>
        event.activityTaskScheduledEventAttributes?.activityType?.name === 'executeStep' &&
        readStep(event).stepId === 'tf'
    );
    expect(scheduled).toBeDefined();
    const started = history.events!.find(
      (event) =>
        event.activityTaskStartedEventAttributes?.scheduledEventId?.toString() ===
        scheduled!.eventId!.toString()
    );
    expect(started?.activityTaskStartedEventAttributes).toMatchObject({
      attempt: 2,
      identity: worker.identities[0]!.identity,
    });
    return await confirmed(scenario.fixture, handle, terminal);
  } finally {
    await worker.stop();
  }
}

async function recover(input: Interrupted): Promise<void> {
  const { fixture, run } = input.scenario;
  const [, tenerife, total] = run.publications;
  const { receipts, events } = await replacement(input, 'RunCompleted');
  expect(receipts.map((item) => item.publication.nodeId)).toEqual(['gc', 'tf', 'total']);
  const receipt = receipts[1]!;
  expect(receipt.publication.outcome).toBe('verified-existing');
  expect(receipt.rowsWritten).toBe(0);
  expect(receipt.rowsInTarget).toBe(1);
  expect(input.committed[0]!.marker).toContain(receipt.publication.token);
  expect(await observe(fixture, tenerife!.relation)).toEqual(input.committed);
  const rows = await observe(fixture, total!.relation);
  expect(rows.map((row) => row.status)).toEqual(['ready', 'today']);
  expect(
    events.filter((event) => event.eventType === 'StepStarted').map((event) => event.stepId)
  ).toEqual(['gc', 'tf', 'total']);
}

async function rejectUnconfirmed(input: Interrupted): Promise<void> {
  const { fixture, run } = input.scenario;
  const [, tenerife, total] = run.publications;
  const yesterday = await observe(fixture, total!.relation);
  await fixture.postgres.query('COMMENT ON TABLE public.' + tenerife!.relation + ' IS NULL');
  const unknown = await observe(fixture, tenerife!.relation);
  const { receipts, events } = await replacement(input, 'RunFailed');
  expect(receipts.map((item) => item.publication.nodeId)).toEqual(['gc']);
  expect(
    events.filter((event) => event.eventType === 'StepStarted').map((event) => event.stepId)
  ).toEqual(['gc', 'tf']);
  expect(await observe(fixture, tenerife!.relation)).toEqual(unknown);
  expect(await observe(fixture, total!.relation)).toEqual(yesterday);
}

async function confirmedControl({ fixture, run, start }: Scenario): Promise<void> {
  const worker = await startPublicationWorkers(fixture, [2]);
  try {
    const handle = await start();
    await handle.result();
    const { events, receipts } = await confirmed(fixture, handle, 'RunCompleted');
    expect(
      events.filter((event) => event.eventType === 'StepCompleted').map((event) => event.stepId)
    ).toEqual(['gc', 'tf', 'total']);
    expect(receipts[2]!.rowsInTarget).toEqual(1);
    expect(
      (await observe(fixture, run.publications[2]!.relation)).map((row) => row.order_id)
    ).toEqual(['7']);
  } finally {
    await worker.stop();
  }
}

describeIfPg('Dependent PostgreSQL publication', () => {
  it(
    'publishes the independent result after the mandatory predecessor succeeds',
    () => withDependentPublication(confirmedControl, true),
    timeout
  );
  it(
    'blocks publication when its mandatory predecessor fails without a physical read',
    () => withDependentPublication((scenario) => failOrCancel(scenario, 'fail'), true),
    timeout
  );
  it(
    'retains the first receipt and blocks the old total when TF fails',
    () => withDependentPublication((s) => failOrCancel(s, 'fail')),
    timeout
  );
  it(
    'cancels the blocked TF publication without changing the prior target or total',
    () => withDependentPublication((s) => failOrCancel(s, 'cancel')),
    timeout
  );
  it(
    'recovers the committed TF row without writing again when its worker disappears',
    () => withDependentPublication((scenario) => interrupt(scenario, recover)),
    timeout
  );
  it(
    'blocks the total if the committed TF publication cannot be verified',
    () => withDependentPublication((scenario) => interrupt(scenario, rejectUnconfirmed)),
    timeout
  );
});
