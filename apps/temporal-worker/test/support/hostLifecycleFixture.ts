/** Owned concern: control native completion independently of host shutdown in unit tests. */
import type { TemporalWorkerRunResult } from '@dvt/adapter-temporal';
import { vi, type Mock, type MockInstance } from 'vitest';

import type { runTemporalWorkerHost } from '../../src/host/runTemporalWorkerHost.js';
import type { TemporalWorkerMonitor } from '../../src/ops/TemporalWorkerMonitor.js';
import type { RuntimeHandle } from '../../src/runtime/createTemporalWorkerRuntime.js';

import { createEnv, createMonitor, deferred } from './workerLifecycleBarriers.js';
type HostTestRuntime = { [Key in keyof RuntimeHandle]: Mock<RuntimeHandle[Key]> };
interface HostLifecycleFixture {
  completion: ReturnType<typeof deferred<TemporalWorkerRunResult>>;
  ready: ReturnType<typeof deferred<void>>;
  stopping: ReturnType<typeof deferred<void>>;
  releaseStop: ReturnType<typeof deferred<void>>;
  shutdown: globalThis.AbortController;
  monitor: TemporalWorkerMonitor;
  onStarted: MockInstance<TemporalWorkerMonitor['onStarted']>;
  runtime: HostTestRuntime;
  operationalServer: { start: Mock<() => Promise<void>>; stop: Mock<() => Promise<void>> };
  options: Parameters<typeof runTemporalWorkerHost>[0];
}

export function createHostLifecycleFixture(): HostLifecycleFixture {
  const completion = deferred<TemporalWorkerRunResult>();
  const ready = deferred();
  const stopping = deferred();
  const releaseStop = deferred();
  const shutdown = new globalThis.AbortController();
  const monitor = createMonitor();
  const onStartedOriginal = monitor.onStarted.bind(monitor);
  const onStarted = vi.spyOn(monitor, 'onStarted').mockImplementation(() => {
    onStartedOriginal();
    ready.resolve();
  });
  const runtime = {
    start: vi.fn(async (_signal?: globalThis.AbortSignal) => undefined),
    stop: vi.fn(async () => {
      stopping.resolve();
      await releaseStop.promise;
    }),
    getRunCompletion: vi.fn<() => Promise<TemporalWorkerRunResult> | null>(
      () => completion.promise
    ),
    getRunStateCircuitSnapshot: vi.fn(() => ({
      state: 'closed' as const,
      consecutiveFailures: 0,
      openUntilEpochMs: null,
      tripCount: 0,
      rejectionCount: 0,
      failureCount: 0,
      timeoutCount: 0,
      halfOpenProbeCount: 0,
    })),
  };
  const operationalServer = {
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
  };
  const options = {
    env: createEnv(),
    logger: { info() {}, error() {} },
    monitor,
    operationalServer,
    shutdownSignal: shutdown.signal,
    createRuntime: async () => runtime,
  };
  return {
    completion,
    ready,
    stopping,
    releaseStop,
    shutdown,
    monitor,
    onStarted,
    runtime,
    operationalServer,
    options,
  };
}
