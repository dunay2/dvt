/** Exercise the same physical dependencies and prior tokens across two real Runs. */
import { DvtPostgresPublicationsSchema, type DvtPostgresPublicationEvidence } from '@dvt/contracts';
import { expect } from 'vitest';

import {
  prepareRun,
  storePublicationPlan,
  startWorkflow,
  withPublicationFixture,
  type Fixture,
  type Handle,
  type Run,
} from './dvtPostgresServiceFixture.js';
import { createPublicationBarrier } from './dvtPublicationBarrier.js';
import { startPublicationWorkers } from './dvtPublicationWorkers.js';
import { waitForRunCompleted } from './temporalWorkerServiceTestSupport.js';

type Barrier = Awaited<ReturnType<typeof createPublicationBarrier>>;
type Terminal = 'RunCompleted' | 'RunFailed' | 'RunCancelled';
type Receipt = DvtPostgresPublicationEvidence;
export type Scenario = Readonly<{
  fixture: Fixture;
  tf: Barrier;
  run: Run;
  previous: Receipt[];
  start: () => Promise<Handle>;
}>;

function buildRun(
  fixture: Fixture,
  tf: Barrier,
  targets: string[],
  options: { previous: Receipt[]; requireTf: boolean }
): Run {
  const { previous, requireTf } = options;
  const [gc, tenerife, total] = targets;
  const source = (table: string): Run['publications'][number]['sourceSchemas'][number] => ({
    table,
    schema: 'public',
    columns: [
      { name: 'order_id', postgresType: 'bigint' },
      { name: 'status', postgresType: 'text' },
    ],
  });
  const expected = (stepId: string): string =>
    previous.find((item) => item.publication.nodeId === stepId)?.publication.token ?? 'absent';
  return {
    runId: fixture.taskQueue + (previous.length ? '-today' : '-yesterday'),
    maxInFlight: 1,
    publications: [
      {
        stepId: 'gc',
        relation: gc!,
        sql: fixture.sql,
        dependsOn: [],
        sourceSchemas: [],
        expectedPredecessorToken: expected('gc'),
      },
      {
        stepId: 'tf',
        relation: tenerife!,
        sql: tf.sql,
        dependsOn: [],
        sourceSchemas: [source(tf.name)],
        expectedPredecessorToken: expected('tf'),
      },
      {
        stepId: 'total',
        relation: total!,
        sql:
          'SELECT order_id, status FROM public.' +
          gc +
          (requireTf ? '' : ' UNION ALL SELECT order_id, status FROM public.' + tenerife),
        dependsOn: ['gc', 'tf'],
        sourceSchemas: requireTf ? [source(gc!)] : [source(gc!), source(tenerife!)],
        ...(requireTf ? { requiredPublications: ['tf'] } : {}),
        expectedPredecessorToken: expected('total'),
      },
    ],
  };
}

type Events = Awaited<ReturnType<typeof waitForRunCompleted>>;
export async function confirmed(
  fixture: Fixture,
  handle: Handle,
  terminal: Terminal
): Promise<{ events: Events; receipts: Receipt[] }> {
  const events = await waitForRunCompleted({
    connectionString: fixture.connectionString,
    schema: 'dvt',
    tenantId: 'tenant-dvt-service',
    runId: handle.workflowId,
    terminal,
    timeoutMs: 35000,
  });
  expect(
    events
      .filter((event) => ['RunCompleted', 'RunFailed', 'RunCancelled'].includes(event.eventType))
      .map((event) => event.eventType)
  ).toEqual([terminal]);
  const receipts = DvtPostgresPublicationsSchema.parse(
    events
      .filter((event) => event.eventType === 'StepCompleted')
      .map((event) => event.payload?.['resultEvidence'])
  );
  return { events, receipts };
}

type Row = { order_id: string; status: string; marker: string; transaction: string };
export async function observe(fixture: Fixture, relation: string): Promise<Row[]> {
  const { rows } = await fixture.postgres.query<Row>(
    "SELECT order_id::text, status, xmin::text AS transaction, obj_description(tableoid, 'pg_class') AS marker FROM public." +
      relation +
      ' ORDER BY order_id'
  );
  return rows;
}

async function publishPrevious(
  fixture: Fixture,
  prior: Awaited<ReturnType<typeof prepareRun>>
): Promise<Receipt[]> {
  const worker = await startPublicationWorkers(fixture, [1]);
  try {
    const handle = await startWorkflow(prior);
    await handle.result();
    const { receipts } = await confirmed(fixture, handle, 'RunCompleted');
    expect(receipts.map((item) => item.publication.nodeId)).toEqual(['gc', 'tf', 'total']);
    return receipts;
  } finally {
    await worker.stop();
  }
}

export async function withDependentPublication(
  check: (scenario: Scenario) => Promise<void>,
  requireTf = false
): Promise<void> {
  await withPublicationFixture(3, async (fixture, targets, source) => {
    const tf = await createPublicationBarrier(fixture.postgres, source.name + '0');
    try {
      await fixture.postgres.query(
        'UPDATE public.' + tf.name + " SET order_id = 8, status = 'island'"
      );
      const initial = buildRun(fixture, tf, targets[0]!, { previous: [], requireTf });
      const stored = await storePublicationPlan(fixture, initial);
      const previous = await publishPrevious(fixture, await prepareRun(fixture, initial, stored));
      const run = buildRun(fixture, tf, targets[0]!, { previous, requireTf });
      const prepared = await prepareRun(fixture, run, stored);
      await check({ fixture, tf, previous, run, start: () => startWorkflow(prepared) });
    } finally {
      await tf.drop();
    }
  });
}
