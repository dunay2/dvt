/** Owned concern: prove shutdown ordering with a real Temporal SDK activity in flight. */
import { TemporalWorkerHost } from '@dvt/adapter-temporal';
import { RUN_PLAN_WORKFLOW } from '@dvt/contracts';
import { Context } from '@temporalio/activity';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { NativeConnection, Worker } from '@temporalio/worker';
import { expect, vi } from 'vitest';

import { runTemporalWorkerHost } from '../../src/host/runTemporalWorkerHost.js';
import { createOperationalServer } from '../../src/ops/OperationalServer.js';
import { createTemporalWorkerRuntime } from '../../src/runtime/createTemporalWorkerRuntime.js';
import { createTemporalWorkerStores } from '../../src/runtime/temporalWorkerStores.js';

import { createDbtExecutionPlan } from './dbtWorkerProject.js';
import {
  bootstrapRunMetadata,
  storeValidPlanArtifact,
} from './temporalWorkerServiceTestSupport.js';
import {
  createEnv,
  createMonitor,
  deferred,
  waitFor,
  waitForAsync,
  expectReadiness,
} from './workerLifecycleBarriers.js';

type Mode = 'graceful' | 'forced';
async function settleCleanup(
  phase: string,
  operations: readonly (Promise<unknown> | undefined)[]
): Promise<PromiseSettledResult<unknown>[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.allSettled(operations.map((operation) => Promise.resolve(operation))),
      new Promise<PromiseSettledResult<unknown>[]>((resolve) => {
        timer = setTimeout(
          () =>
            resolve([{ status: 'rejected', reason: new Error(`CANARY_CLEANUP_TIMEOUT:${phase}`) }]),
          10_000
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

class ShutdownCanary {
  readonly shutdown = new globalThis.AbortController();
  readonly receipt: string[] = [];
  readonly cleanupResources: Array<() => Promise<void>> = [];
  readonly activityGate = deferred();
  readonly closeGate = deferred();
  readonly monitor = createMonitor();
  readonly server = createOperationalServer({
    host: '127.0.0.1',
    port: 0,
    logger: { info() {} },
    monitor: this.monitor,
  });
  readonly onSignal = (): void => {
    // The SDK queues its callback. Exercise shutdown when draining is already underway.
    globalThis.queueMicrotask(() => this.shutdown.abort());
  };
  nativeRunSettled = false;
  connectionCloseEntered = false;
  nativeWorker?: Worker;
  nativeRun?: Promise<void>;
  hostShutdownState: string | undefined;
  activityCancellation?: globalThis.AbortSignal;
  temporalEnv?: TestWorkflowEnvironment;
  hostCompletion?: Promise<{ error?: unknown }>;
  expectedNativeFailure?: Error;
  constructor(readonly kind: Mode) {}

  private observeClose(name: string, resource: { close?: () => Promise<void> }): void {
    const original = resource.close;
    if (original === undefined) throw new Error(`CANARY_CLOSE_MISSING:${name}`);
    let closed = false;
    resource.close = async () => {
      expect(this.nativeRunSettled, `${name} must wait for the native run`).toBe(true);
      if (this.kind === 'forced' && name === 'connection.close') {
        this.connectionCloseEntered = true;
        await this.closeGate.promise;
      }
      await original.call(resource);
      closed = true;
      this.receipt.push(name);
    };
    this.cleanupResources.push(async () => {
      resource.close = original;
      if (!closed) await original.call(resource);
    });
  }

  private observeSdk(): void {
    const createWorker = Worker.create.bind(Worker);

    vi.spyOn(Worker, 'create').mockImplementation(async (options) => {
      // Only the explicit fixture changes the SDK's documented shutdown deadline.
      const worker = await createWorker({
        ...options,
        ...(this.kind === 'forced' ? { shutdownForceTime: '1s' } : {}),
      });
      this.nativeWorker = worker;
      const run = worker.run.bind(worker);
      vi.spyOn(worker, 'run').mockImplementation(() => {
        this.nativeRun = run().finally(() => {
          this.nativeRunSettled = true;
          this.receipt.push('worker.run');
        });
        return this.nativeRun;
      });
      return worker;
    });
  }

  private async holdActivity(): Promise<never> {
    const cancellation = Context.current().cancellationSignal;
    this.activityCancellation = cancellation;

    await this.activityGate.promise;
    if (!cancellation.aborted) throw new Error('CANARY_ACTIVITY_NOT_CANCELLED');
    throw cancellation.reason;
  }
  private startHost(env: ReturnType<typeof createEnv>): void {
    const server = this.server;
    const stores = createTemporalWorkerStores(env, {}, true);
    this.observeClose('state-store.close', stores.stateStore);
    this.observeClose('plan-reader.close', stores.planArtifactReader);
    this.observeSdk();
    this.hostCompletion = runTemporalWorkerHost({
      env,
      logger: { info() {}, error() {} },
      monitor: this.monitor,
      shutdownSignal: this.shutdown.signal,
      operationalServer: {
        start: () => server.start(),
        stop: async () => {
          await server.stop();
          this.receipt.push('operational-server.stop');
        },
      },
      createRuntime: (runtimeEnv, logger) =>
        createTemporalWorkerRuntime(runtimeEnv, logger, {
          stateStoreFactory: () => stores.stateStore,
          planArtifactReaderFactory: () => stores.planArtifactReader,
          connectionFactory: async (config) => {
            const connection = await NativeConnection.connect({
              address: config.connection.address,
            });
            this.observeClose('connection.close', connection);
            return connection;
          },
          hostFactory: (config) => {
            const host = new TemporalWorkerHost({
              ...config,
              stepExecutors: [
                {
                  canExecute: () => true,
                  execute: () => this.holdActivity(),
                },
              ],
            });
            const stop = host.shutdown.bind(host);
            vi.spyOn(host, 'shutdown').mockImplementation(() => {
              this.hostShutdownState = this.nativeWorker?.getState();
              return stop();
            });
            return host;
          },
        }),
    }).then(
      () => ({}),
      (error: unknown) => ({ error })
    );
  }

  private async graceful(): Promise<void> {
    process.once('SIGTERM', this.onSignal);
    process.kill(process.pid, 'SIGTERM');
    await waitFor(() => this.hostShutdownState !== undefined, 5_000);
    await waitFor(() => this.activityCancellation?.aborted === true, 5_000);
    expect(['DRAINING', 'DRAINED']).toContain(this.hostShutdownState);
    expect(this.nativeRunSettled).toBe(false);
    expect(this.receipt).toEqual([]);
    this.activityGate.resolve();
    expect(await this.hostCompletion).toEqual({});
  }

  private async forced(): Promise<void> {
    if (this.nativeWorker === undefined) throw new Error('CANARY_WORKER_MISSING');
    // Exercise original SDK failure independently of the application AbortSignal.
    this.nativeWorker.shutdown();
    await waitFor(() => this.nativeWorker?.getState() === 'FAILED', 5_000);
    expect(this.activityCancellation?.aborted).toBe(true);
    // The real SDK deadline has fired; release the fixture so leftover activity work
    // cannot outlive the test's native resources. Worker.run remains untouched.
    this.activityGate.resolve();
    await waitFor(() => this.connectionCloseEntered, 10_000);
    expect(this.shutdown.signal.aborted).toBe(false);
    expect(this.nativeRunSettled).toBe(true);
    expect(this.hostShutdownState).toBe('FAILED');
    expect(this.receipt).toEqual(['worker.run']);
    expect(this.monitor.getHealthSnapshot().ready).toBe(false);
    await expectReadiness(this.server, false);
    this.closeGate.resolve();
    await this.assertNativeFailure();
  }

  private async assertNativeFailure(): Promise<void> {
    const result = await this.hostCompletion;
    const nativeFailure = await this.nativeRun?.then(
      () => undefined,
      (error: unknown) => error
    );
    if (!(nativeFailure instanceof Error)) {
      throw new Error('CANARY_EXPECTED_REAL_SDK_SHUTDOWN_FAILURE');
    }
    this.expectedNativeFailure = nativeFailure;
    expect(result?.error).toBe(nativeFailure);
  }

  async verify(): Promise<void> {
    const connectionString =
      process.env['DVT_PG_URL'] ??
      process.env['DATABASE_URL'] ??
      'postgresql://dvt:dvt@localhost:5432/dvt';
    const runId = `run-worker-drain-${Date.now()}`;
    const taskQueue = `worker-drain-${Date.now()}`;
    const ownership = { tenantId: 't-it', projectId: 'p-it', environmentId: 'test', runId };
    const planRef = await storeValidPlanArtifact({
      connectionString,
      schema: 'dvt',
      plan: createDbtExecutionPlan(ownership),
      ...ownership,
    });
    await bootstrapRunMetadata({
      connectionString,
      schema: 'dvt',
      namespace: 'default',
      taskQueue,
      planRef,
      ...ownership,
    });
    this.temporalEnv = await TestWorkflowEnvironment.createLocal();
    const env = {
      ...createEnv(),
      DATABASE_URL: connectionString,
      TEMPORAL_ADDRESS: this.temporalEnv.address,
      TEMPORAL_TASK_QUEUE: taskQueue,
      DVT_TEMPORAL_WORKER_RUN_MIGRATIONS: true,
      DVT_TEMPORAL_ADMIN_PORT: 0,
    };
    this.startHost(env);
    await waitForAsync(async () => this.monitor.getHealthSnapshot().ready);
    await this.temporalEnv.client.workflow.start(RUN_PLAN_WORKFLOW, {
      taskQueue,
      workflowId: runId,
      args: [
        {
          planRef,
          ctx: {
            ...ownership,
            targetAdapter: 'temporal',
            logicalAttemptId: 1,
            originRunId: runId,
          },
          maxContinueAsNewPayloadBytes: 500_000,
          continueAsNewAfterLayerCount: 100,
        },
      ],
    });
    await waitFor(() => this.activityCancellation !== undefined, 30_000);
    if (this.kind === 'graceful') await this.graceful();
    else await this.forced();
    expect(this.receipt).toEqual([
      'worker.run',
      'connection.close',
      'state-store.close',
      'plan-reader.close',
      'operational-server.stop',
    ]);
  }

  async dispose(): Promise<unknown[]> {
    process.off('SIGTERM', this.onSignal);
    this.closeGate.resolve();
    this.shutdown.abort();
    this.activityGate.resolve();
    const joins = await settleCleanup('host-and-native-run', [
      this.hostCompletion,
      this.nativeRun?.catch((error: unknown) => {
        if (this.expectedNativeFailure === undefined || error !== this.expectedNativeFailure)
          throw error;
      }),
    ]);
    const cleanup = await settleCleanup(
      'owned-resources',
      this.cleanupResources.map((close) => Promise.resolve().then(close))
    );
    vi.restoreAllMocks();
    const teardown = await settleCleanup('operational-and-temporal-servers', [
      this.server.stop(),
      this.temporalEnv?.teardown(),
    ]);
    return [...joins, ...cleanup, ...teardown]
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason);
  }
}

export async function exerciseWorkerShutdown(kind: Mode): Promise<void> {
  const probe = new ShutdownCanary(kind);
  let testFailure: { error: unknown } | undefined;
  try {
    await probe.verify();
  } catch (error) {
    testFailure = { error };
  }
  const cleanupErrors = await probe.dispose();
  if (cleanupErrors.length > 0) {
    throw new AggregateError(
      [...(testFailure === undefined ? [] : [testFailure.error]), ...cleanupErrors],
      'canary cleanup failed',
      { cause: testFailure?.error ?? cleanupErrors[0] }
    );
  }
  if (testFailure !== undefined) throw testFailure.error;
}
