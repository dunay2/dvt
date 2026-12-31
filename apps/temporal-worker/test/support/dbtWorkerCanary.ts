/** Owned concern: verify actual dbt views, events and readiness against a disposable lease. */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  dbtEventDiagnostic,
  parseRunExecutionContext,
  parseRunExecutionContextRef,
  RUN_PLAN_WORKFLOW,
} from '@dvt/contracts';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { expect, vi } from 'vitest';

import { runTemporalWorkerHost } from '../../src/host/runTemporalWorkerHost.js';
import { createOperationalServer } from '../../src/ops/OperationalServer.js';
import { TemporalWorkerMonitor } from '../../src/ops/TemporalWorkerMonitor.js';
import { loadEnv } from '../../src/plugins/env.js';

import {
  createDbtProjectBundle,
  createDbtExecutionPlan,
  provisionDbtCanary,
  sha256Hex,
} from './dbtWorkerProject.js';
import {
  bootstrapRunMetadata,
  storeValidPlanArtifact,
  waitForRunCompleted,
} from './temporalWorkerServiceTestSupport.js';
import { getOperationalJson, waitForAsync } from './workerLifecycleBarriers.js';

const schema = 'dvt';
const tenantId = 't-it';
const projectId = 'p-it';
const environmentId = 'test';
const namespace = 'default';
type Inputs = Readonly<{
  connectionString: string;
  canaryRoot: string;
  artifactRoot: string;
  taskQueue: string;
  runId: string;
}>;

async function prepareDbtWorkflow({
  connectionString,
  canaryRoot,
  artifactRoot,
  taskQueue,
  runId,
}: Inputs): Promise<{
  planRef: Awaited<ReturnType<typeof storeValidPlanArtifact>>;
  ctx: { runExecutionContextRef: ReturnType<typeof parseRunExecutionContextRef> };
}> {
  const runExecutionContextPath = join(artifactRoot, 'run-execution-context.json');
  await mkdir(artifactRoot, { recursive: true });
  const { bundlePath, bundleSha256, bundleSizeBytes } = await createDbtProjectBundle({
    canaryRoot,
    artifactRoot,
    tenantId,
  });
  const plan = createDbtExecutionPlan({ tenantId, projectId, environmentId, runId });
  const planRef = await storeValidPlanArtifact({
    connectionString,
    schema,
    plan,
    tenantId,
    projectId,
    environmentId,
  });
  const ctxBase = {
    tenantId,
    projectId,
    environmentId,
    runId,
    targetAdapter: 'temporal' as const,
    logicalAttemptId: 1,
    originRunId: runId,
  };
  const runExecutionContext = parseRunExecutionContext({
    schemaVersion: 'v1.0',
    planId: planRef.planId,
    planVersion: planRef.planVersion,
    planSha256: planRef.sha256,
    tenantId,
    projectId,
    environmentId,
    targetAdapter: ctxBase.targetAdapter,
    createdAtIso: '2026-05-14T00:00:00.000Z',
    createdBy: 'local-canary',
    pluginContexts: {
      dbt: {
        projectBundleRef: {
          uri: pathToFileURL(bundlePath).href,
          kind: 'dbt-project-bundle',
          sha256: bundleSha256,
          tenantId,
          sizeBytes: bundleSizeBytes,
        },
        targetProfile: 'dbt-dev',
        credentialRef: 'env:DVT_DBT_CANARY_PROFILE',
      },
    },
  });
  const runExecutionContextBytes = Buffer.from(JSON.stringify(runExecutionContext), 'utf8');
  await writeFile(runExecutionContextPath, runExecutionContextBytes);
  const ctx = {
    ...ctxBase,
    runExecutionContextRef: parseRunExecutionContextRef({
      uri: pathToFileURL(runExecutionContextPath).href,
      sha256: sha256Hex(runExecutionContextBytes),
      schemaVersion: runExecutionContext.schemaVersion,
      planId: runExecutionContext.planId,
      planVersion: runExecutionContext.planVersion,
    }),
  };

  await bootstrapRunMetadata({
    connectionString,
    schema,
    tenantId,
    projectId,
    environmentId,
    namespace,
    taskQueue,
    runId,
    planRef,
  });
  return { planRef, ctx };
}

function startCanaryHost(
  { taskQueue, connectionString, artifactRoot, canaryRoot }: Inputs,
  temporalEnv: TestWorkflowEnvironment,
  adminPort: number,
  shutdown: globalThis.AbortController
): Promise<void> {
  const workdirRoot = join(canaryRoot, 'workdir');
  const env = loadEnv({
    NODE_ENV: 'development',
    LOG_LEVEL: 'silent',
    DATABASE_URL: connectionString,
    DVT_PG_SCHEMA: schema,
    DVT_TEMPORAL_WORKER_RUN_MIGRATIONS: 'true',
    TEMPORAL_ADDRESS: temporalEnv.address,
    TEMPORAL_NAMESPACE: namespace,
    TEMPORAL_TASK_QUEUE: taskQueue,
    TEMPORAL_IDENTITY: 'dbt-worker-canary',
    DVT_TEMPORAL_ADMIN_HOST: '127.0.0.1',
    DVT_TEMPORAL_ADMIN_PORT: String(adminPort),
    DVT_TEMPORAL_DBT_ENABLED: 'true',
    DVT_DBT_BIN: process.env['DVT_DBT_BIN'] ?? 'dbt',
    DVT_DBT_WORKDIR_ROOT: workdirRoot,
    DVT_DBT_BUNDLE_STORE_BACKEND: 'file',
    DVT_DBT_BUNDLE_FILE_ROOT: artifactRoot,
  });
  const monitor = new TemporalWorkerMonitor({
    serviceName: env.SERVICE_NAME,
    activitySlots: env.DVT_TEMPORAL_ACTIVITY_SLOTS,
    logger: { info() {}, error() {} },
    enabledCapabilities: ['executor.dbt'],
  });
  const operationalServer = createOperationalServer({
    host: env.DVT_TEMPORAL_ADMIN_HOST,
    port: env.DVT_TEMPORAL_ADMIN_PORT,
    logger: { info() {} },
    monitor,
  });
  return runTemporalWorkerHost({
    env,
    logger: { info() {}, error() {} },
    monitor,
    operationalServer,
    shutdownSignal: shutdown.signal,
  });
}

async function assertReady(adminPort: number): Promise<number> {
  await waitForAsync(async () => (await getOperationalJson(adminPort, '/healthz')).status === 200);
  const readyz = await waitForAsync(async () => {
    const response = await getOperationalJson(adminPort, '/readyz');
    return response.status === 200 &&
      Array.isArray(response.body.capabilities) &&
      response.body.capabilities.includes('executor.dbt')
      ? response
      : false;
  });
  const metricsBefore = await getOperationalText(adminPort, '/metrics');
  const errorCountBefore = metricValue(metricsBefore.body, 'dvt_temporal_worker_error_total');
  expect(readyz.body).toMatchObject({
    ready: true,
    state: 'running',
    capabilities: ['executor.dbt'],
  });
  return errorCountBefore;
}
async function assertMetrics(adminPort: number, errorCountBefore: number): Promise<void> {
  const metricsAfter = await getOperationalText(adminPort, '/metrics');
  expect(metricValue(metricsAfter.body, 'dvt_temporal_worker_up')).toBe(1);
  expect(metricValue(metricsAfter.body, 'dvt_temporal_worker_ready')).toBe(1);
  expect(metricsAfter.body).toContain(
    'dvt_temporal_worker_capability_enabled{capability="executor.dbt"} 1'
  );
  expect(metricValue(metricsAfter.body, 'dvt_temporal_worker_error_total')).toBe(errorCountBefore);
}

function assertDiagnostics(events: Awaited<ReturnType<typeof waitForRunCompleted>>): void {
  const steps = events.filter((event) => event.eventType === 'StepCompleted');
  const digests = steps.map((event) => {
    const diagnostic = dbtEventDiagnostic(event);
    expect(diagnostic?.status).toBe('available');
    return diagnostic?.status === 'available' ? diagnostic.artifactRef.sha256 : undefined;
  });
  expect(new Set(digests).size).toBe(3);
  expect(JSON.stringify(events)).not.toContain('profiles.yml');
  expect(events.map((event) => `${event.eventType}:${event.stepId ?? '-'}`)).toEqual([
    'RunStarted:-',
    'StepStarted:s-1',
    'StepCompleted:s-1',
    'StepStarted:s-2',
    'StepCompleted:s-2',
    'StepStarted:s-3',
    'StepCompleted:s-3',
    'RunCompleted:-',
  ]);
}

export async function exerciseDbtWorker(): Promise<void> {
  const connectionString =
    process.env['DVT_PG_URL'] ??
    process.env['DATABASE_URL'] ??
    'postgresql://dvt:dvt@localhost:5432/dvt';
  const taskQueue = `dvt-worker-dbt-canary-${Date.now()}`;
  const runId = `run-worker-dbt-canary-${Date.now()}`;
  const canaryRoot = await mkdtemp(join(tmpdir(), 'dvt-worker-dbt-canary-'));
  const artifactRoot = join(canaryRoot, 'artifacts');
  let target: Awaited<ReturnType<typeof provisionDbtCanary>> | undefined;
  const adminPort = 9500 + Math.floor(Math.random() * 200);
  let temporalEnv: TestWorkflowEnvironment | undefined;
  let runPromise: Promise<void> | undefined;
  const shutdown = new globalThis.AbortController();

  try {
    target = await provisionDbtCanary(canaryRoot, connectionString);
    vi.stubEnv('DVT_DBT_CANARY_PROFILE', canaryRoot);
    const inputs = { connectionString, canaryRoot, artifactRoot, taskQueue, runId };
    const { ctx, planRef } = await prepareDbtWorkflow(inputs);
    const cli = process.env['DVT_TEMPORAL_CLI_PATH'];
    temporalEnv = await TestWorkflowEnvironment.createLocal(
      cli ? { server: { executable: { type: 'existing-path', path: cli } } } : undefined
    );
    runPromise = startCanaryHost(inputs, temporalEnv, adminPort, shutdown);
    const errorCountBefore = await assertReady(adminPort);
    const workflow = await temporalEnv.client.workflow.start(RUN_PLAN_WORKFLOW, {
      taskQueue,
      workflowId: runId,
      args: [
        {
          planRef,
          ctx,
          maxContinueAsNewPayloadBytes: 500_000,
          continueAsNewAfterLayerCount: 100,
        },
      ],
    });

    await workflow.result();
    const events = await waitForRunCompleted({
      connectionString,
      schema,
      tenantId,
      runId,
    });
    await assertMetrics(adminPort, errorCountBefore);
    expect(await target.verify()).toEqual(['s-1', 's-2', 's-3']);
    assertDiagnostics(events);
  } finally {
    shutdown.abort();
    try {
      await runPromise;
    } finally {
      vi.unstubAllEnvs();
      await Promise.all([
        temporalEnv?.teardown(),
        target?.dispose(),
        rm(canaryRoot, { recursive: true, force: true }),
      ]);
    }
  }
}
async function getOperationalText(
  port: number,
  path: string
): Promise<{ status: number; body: string }> {
  const response = await globalThis.fetch(`http://127.0.0.1:${port}${path}`);
  return {
    status: response.status,
    body: await response.text(),
  };
}

function metricValue(metrics: string, name: string): number {
  const line = metrics.split('\n').find((candidate) => candidate.startsWith(`${name} `));
  if (line === undefined) {
    throw new Error(`METRIC_MISSING:${name}`);
  }
  return Number(line.trim().split(/\s+/).at(-1));
}
