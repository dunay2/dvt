import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { resolveContentAddressedArtifactRuntime } from '@dvt/artifacts';
import {
  DvtPostgresPublicationsSchema,
  DvtOperationalRunWorkloadV1Schema,
  createDvtPostgresRunBindings,
  type DvtOperationalRunWorkloadV1,
  RUN_PLAN_WORKFLOW,
  parseRunExecutionContext,
  parseRunExecutionContextRef,
  type RunExecutionContextRef,
} from '@dvt/contracts';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Client } from 'pg';

import {
  createDvtPostgresExecutionPlan,
  digest,
  type Publication,
  type SqlArtifact,
} from './dvtPostgresPlanFixture.js';
import { createPublicationBarrier } from './dvtPublicationBarrier.js';
import { startPublicationWorkers } from './dvtPublicationWorkers.js';
import {
  bootstrapRunMetadata,
  storeValidPlanArtifact,
  waitForRunCompleted,
} from './temporalWorkerServiceTestSupport.js';

const scope = {
  tenantId: 'tenant-dvt-service',
  projectId: 'project-dvt-service',
  environmentId: 'test',
};
export type PublicationCase = Readonly<{
  slots: readonly number[];
  limits: readonly number[];
  overlap: number;
  outputCount: number;
}>;

export type Run = Readonly<{
  runId: string;
  publications: readonly Publication[];
  maxInFlight: number;
}>;

export type Fixture = Readonly<{
  connectionString: string;
  taskQueue: string;
  workspaceRoot: string;
  temporal: TestWorkflowEnvironment;
  postgres: Client;
  sql: string;
}>;

type PreparedRun = Pick<Fixture, 'temporal' | 'taskQueue'> & {
  runId: string;
  planRef: Awaited<ReturnType<typeof storeValidPlanArtifact>>;
  runContextRef: RunExecutionContextRef;
};
export type Handle = Awaited<ReturnType<TestWorkflowEnvironment['client']['workflow']['start']>>;
type Result = Readonly<{
  run: Run;
  receipts: ReturnType<typeof DvtPostgresPublicationsSchema.parse>;
  rows: readonly { order_id: string; status: string }[][];
  history: Awaited<ReturnType<Handle['fetchHistory']>>;
}>;
type Proof = Readonly<{
  workers: Awaited<ReturnType<typeof startPublicationWorkers>>['identities'];
  queue: string;
  results: readonly Result[];
}>;

export async function executeDvtPostgresServiceVertical(example: PublicationCase): Promise<Proof> {
  return withPublicationFixture(
    example.outputCount,
    async (fixture, relations, barrier) => {
      const runs = example.limits.map((maxInFlight, index) => ({
        runId: 'run-' + fixture.taskQueue + '-' + index,
        publications: relations[index]!.map((relation, step) => ({
          stepId: 'transform-orders-' + step,
          relation,
          sql: fixture.sql,
          dependsOn: [],
          sourceSchemas: [],
          expectedPredecessorToken: 'absent',
        })),
        maxInFlight,
      }));
      return executePublications(fixture, runs, example, barrier);
    },
    example.limits.length
  );
}

type Barrier = Awaited<ReturnType<typeof createPublicationBarrier>>;
export async function withPublicationFixture<T>(
  outputCount: number,
  exercise: (fixture: Fixture, targets: string[][], barrier: Barrier) => Promise<T>,
  runCount = 1
): Promise<T> {
  const connectionString =
    process.env['DVT_PG_URL'] ??
    process.env['DATABASE_URL'] ??
    'postgresql://dvt:dvt@localhost:5432/dvt';
  const temporalAddress = process.env['DVT_HET1_TEMPORAL_ADDRESS'] ?? '127.0.0.1:7233';
  const suffix = `${process.pid}_${Date.now()}`;
  const taskQueue = 'dvt-postgres-' + suffix;
  const targets = Array.from({ length: runCount }, (_, index) =>
    Array.from(
      { length: outputCount },
      (_, step) => 'dvt_orders_' + suffix + '_' + index + '_' + step
    )
  );
  const workspaceRoot = await mkdtemp(join(tmpdir(), 'dvt-postgres-service-'));
  const postgres = new Client({ connectionString });
  let temporal: TestWorkflowEnvironment | undefined;
  try {
    await postgres.connect();
    temporal = await TestWorkflowEnvironment.createFromExistingServer({
      address: temporalAddress,
      namespace: 'default',
    });
    const barrier = await createPublicationBarrier(postgres, 'proof_' + suffix);
    const fixture = {
      connectionString,
      temporal,
      taskQueue,
      workspaceRoot,
      postgres,
      sql: barrier.sql,
    };
    try {
      return await exercise(fixture, targets, barrier);
    } finally {
      await barrier.drop();
      for (const relation of targets.flat()) {
        await postgres.query(`DROP TABLE IF EXISTS public."${relation}"`);
      }
    }
  } finally {
    await temporal?.teardown();
    await postgres.end();
    await rm(workspaceRoot, { recursive: true, force: true });
  }
}

async function executePublications(
  fixture: Fixture,
  runs: readonly Run[],
  example: PublicationCase,
  barrier: Barrier
): Promise<Proof> {
  const prepared: PreparedRun[] = [];
  for (const run of runs) {
    prepared.push(await prepareRun(fixture, run, await storePublicationPlan(fixture, run)));
  }
  const workers = await startPublicationWorkers(fixture, example.slots);
  try {
    const handles = await barrier.withReaders(example.overlap, () =>
      Promise.all(prepared.map((run) => startWorkflow(run)))
    );
    const results = [];
    for (const [index, handle] of handles.entries()) {
      results.push(await readResults(fixture, runs[index]!, handle));
    }
    return { results, workers: workers.identities, queue: fixture.taskQueue };
  } finally {
    await workers.stop();
  }
}

type StoredPlan = {
  planRef: Awaited<ReturnType<typeof storeValidPlanArtifact>>;
  workloads: DvtOperationalRunWorkloadV1[];
};

export async function storePublicationPlan(fixture: Fixture, run: Run): Promise<StoredPlan> {
  const { workspaceRoot, connectionString } = fixture;
  const projected = [];
  for (const publication of run.publications) {
    projected.push({ ...publication, artifact: await storeSql(workspaceRoot, publication.sql) });
  }
  const plan = createDvtPostgresExecutionPlan({
    ...scope,
    publications: projected,
    maxInFlight: run.maxInFlight,
  });
  const planRef = await storeValidPlanArtifact({ connectionString, schema: 'dvt', plan, ...scope });
  return {
    planRef,
    workloads: plan.steps.map((step) =>
      DvtOperationalRunWorkloadV1Schema.parse(step.stepTypeConfig)
    ),
  };
}

export async function prepareRun(
  fixture: Fixture,
  run: Run,
  stored: StoredPlan
): Promise<PreparedRun> {
  const { workspaceRoot, connectionString, taskQueue } = fixture;
  const { runId, publications } = run;
  const { planRef, workloads } = stored;
  const artifactRoot = join(workspaceRoot, '.dvt', 'run-context-artifacts');
  await mkdir(artifactRoot, { recursive: true });
  const runContextRef = await writeRunContextArtifact({
    artifactRoot,
    planRef,
    runId,
    workloads: workloads.map((workload, index) => ({
      workload,
      expectedPredecessorToken: publications[index]!.expectedPredecessorToken,
    })),
  });
  await bootstrapRunMetadata({
    connectionString,
    schema: 'dvt',
    ...scope,
    namespace: 'default',
    taskQueue,
    runId,
    planRef,
  });

  return { temporal: fixture.temporal, taskQueue, runId, planRef, runContextRef };
}

async function storeSql(workspaceRoot: string, sql: string): Promise<SqlArtifact> {
  const sqlBytes = Buffer.from(sql, 'utf8');
  const store = resolveContentAddressedArtifactRuntime({ NODE_ENV: 'development' }, workspaceRoot);
  if (!store) throw new Error('DVT_SQL_ARTIFACT_RUNTIME_MISSING');
  const identity = { tenantId: 'tenant-dvt-service', sha256: digest(sqlBytes) };
  const storageUri = store.locateArtifact(identity);
  await store.artifactStore.publish({
    ...identity,
    storageUri,
    mediaType: 'text/plain',
    sizeBytes: sqlBytes.byteLength,
    bytes: sqlBytes,
  });
  return { storageUri, sha256: identity.sha256, sizeBytes: sqlBytes.byteLength };
}

async function writeRunContextArtifact(args: {
  artifactRoot: string;
  planRef: Awaited<ReturnType<typeof storeValidPlanArtifact>>;
  runId: string;
  workloads: readonly { workload: DvtOperationalRunWorkloadV1; expectedPredecessorToken: string }[];
}): Promise<RunExecutionContextRef> {
  const context = parseRunExecutionContext({
    schemaVersion: 'v1.0',
    planId: args.planRef.planId,
    planVersion: args.planRef.planVersion,
    planSha256: args.planRef.sha256,
    ...scope,
    targetAdapter: 'temporal',
    createdAtIso: '2026-09-15T12:00:00.000Z',
    createdBy: 'service-test',
    pluginContexts: {
      'dvt-postgres': {
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          connectionId: 'warehouse-a',
          provider: 'postgres',
        },
        credentialRef: 'postgres:warehouse-a',
        schemaVersion: 'dvt-postgres-run.v1',
        publications: createDvtPostgresRunBindings(
          {
            runId: args.runId,
            planId: args.planRef.planId,
            planVersion: args.planRef.planVersion,
            planSha256: args.planRef.sha256,
          },
          args.workloads
        ),
      },
    },
  });
  const bytes = Buffer.from(JSON.stringify(context), 'utf8');
  const path = join(args.artifactRoot, args.runId + '.json');
  await writeFile(path, bytes);
  return parseRunExecutionContextRef({
    uri: pathToFileURL(path).href,
    sha256: digest(bytes),
    schemaVersion: context.schemaVersion,
    planId: context.planId,
    planVersion: context.planVersion,
  });
}

export async function startWorkflow(args: PreparedRun): Promise<Handle> {
  return args.temporal.client.workflow.start(RUN_PLAN_WORKFLOW, {
    taskQueue: args.taskQueue,
    workflowId: args.runId,
    workflowExecutionTimeout: 90_000,
    args: [
      {
        planRef: args.planRef,
        ctx: {
          ...scope,
          runId: args.runId,
          targetAdapter: 'temporal',
          logicalAttemptId: 1,
          originRunId: args.runId,
          runExecutionContextRef: args.runContextRef,
        },
        maxContinueAsNewPayloadBytes: 500_000,
        continueAsNewAfterLayerCount: 100,
      },
    ],
  });
}

async function readResults(fixture: Fixture, run: Run, handle: Handle): Promise<Result> {
  await handle.result();
  const events = await waitForRunCompleted({
    connectionString: fixture.connectionString,
    schema: 'dvt',
    tenantId: scope.tenantId,
    runId: run.runId,
  });
  const receipts = DvtPostgresPublicationsSchema.parse(
    events
      .filter((event) => event.eventType === 'StepCompleted')
      .map((event) => event.payload?.['resultEvidence'])
  );
  const rows = [];
  for (const { relation } of run.publications) {
    const result = await fixture.postgres.query<{ order_id: string; status: string }>(
      `SELECT order_id::text, status FROM public."${relation}" ORDER BY order_id`
    );
    rows.push(result.rows);
  }
  return { run, receipts, rows, history: await handle.fetchHistory() };
}
