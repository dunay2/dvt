import type { TemporalWorkerRunResult } from '@dvt/adapter-temporal';
import { describe, expect, it, vi } from 'vitest';

import { runTemporalWorkerHost } from '../../src/host/runTemporalWorkerHost.js';
import { createOperationalServer } from '../../src/ops/OperationalServer.js';
import { exerciseDbtWorker } from '../support/dbtWorkerCanary.js';
import { createHostLifecycleFixture } from '../support/hostLifecycleFixture.js';
import {
  createEnv,
  createMonitor,
  deferred,
  waitFor,
  withDeadline,
  expectReadiness,
} from '../support/workerLifecycleBarriers.js';
import { exerciseWorkerShutdown } from '../support/workerShutdownCanary.js';

describe('runTemporalWorkerHost', () => {
  it('starts runtime, waits for abort, and stops cleanly', async () => {
    const completion = deferred<TemporalWorkerRunResult>();
    const start = vi.fn(async () => undefined);
    const stop = vi.fn(async () => {
      completion.resolve({ status: 'completed' });
    });
    const operationalServer = {
      start: vi.fn(async () => undefined),
      stop: vi.fn(async () => undefined),
    };
    const shutdown = new globalThis.AbortController();
    const monitor = createMonitor();
    let receivedSignal: globalThis.AbortSignal | undefined;

    const runPromise = runTemporalWorkerHost({
      env: createEnv(),
      logger: { info() {}, error() {} },
      monitor,
      operationalServer,
      shutdownSignal: shutdown.signal,
      createRuntime: async () => ({
        start: async (signal?: globalThis.AbortSignal) => {
          receivedSignal = signal;
          await start();
        },
        stop,
        getRunCompletion: () => completion.promise,
        getRunStateCircuitSnapshot: () => ({
          state: 'closed',
          consecutiveFailures: 0,
          openUntilEpochMs: null,
          tripCount: 0,
          rejectionCount: 0,
          failureCount: 0,
          timeoutCount: 0,
          halfOpenProbeCount: 0,
        }),
      }),
    });

    await waitFor(() => start.mock.calls.length === 1);
    shutdown.abort();
    await runPromise;

    expect(receivedSignal).toBe(shutdown.signal);
    expect(operationalServer.start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(operationalServer.stop).toHaveBeenCalledTimes(1);
    expect(monitor.getHealthSnapshot().state).toBe('stopped');
  });

  it('skips runtime bootstrap when shutdown was already requested', async () => {
    const operationalServer = {
      start: vi.fn(async () => undefined),
      stop: vi.fn(async () => undefined),
    };
    const shutdown = new globalThis.AbortController();
    shutdown.abort();
    const monitor = createMonitor();

    await runTemporalWorkerHost({
      env: createEnv(),
      logger: { info() {}, error() {} },
      monitor,
      operationalServer,
      shutdownSignal: shutdown.signal,
      createRuntime: async () => {
        throw new Error('runtime should not be created when shutdown is already requested');
      },
    });

    expect(operationalServer.start).toHaveBeenCalledTimes(1);
    expect(operationalServer.stop).toHaveBeenCalledTimes(1);
    expect(monitor.getHealthSnapshot().state).toBe('stopped');
  });
});

describe('worker termination propagation', () => {
  it.each([new Error('diagnostic sink failed'), undefined])(
    'reports SDK and diagnostic errors while closing resources: %s',
    async (diagnosticError) => {
      const fixture = createHostLifecycleFixture();
      const fatal = new Error('native SDK failed');
      fixture.completion.resolve({ status: 'failed', error: fatal, diagnosticError });
      fixture.releaseStop.resolve();
      const error = await runTemporalWorkerHost(fixture.options).catch(
        (failure: unknown) => failure
      );
      expect(error).toBeInstanceOf(AggregateError);
      expect((error as AggregateError).errors).toEqual([
        fatal,
        diagnosticError === undefined ? new Error('UnknownError') : diagnosticError,
      ]);
      expect(fixture.runtime.stop).toHaveBeenCalledTimes(1);
      expect(fixture.operationalServer.stop).toHaveBeenCalledTimes(1);
    }
  );

  it('closes resources when a completion provider violates its fulfilled-result contract', async () => {
    const fixture = createHostLifecycleFixture();
    const violation = new Error('completion provider rejected');
    fixture.runtime.getRunCompletion.mockReturnValue(Promise.reject(violation));
    fixture.releaseStop.resolve();
    const result = runTemporalWorkerHost(fixture.options).catch((error: unknown) => error);
    expect(await withDeadline(result)).toBe(violation);
    expect(fixture.runtime.stop).toHaveBeenCalledTimes(1);
    expect(fixture.operationalServer.stop).toHaveBeenCalledTimes(1);
  });

  it.each(['completed', 'failed', 'immediate-failure', 'abort-and-failure'] as const)(
    'withdraws real HTTP readiness and joins cleanup on %s',
    async (scenario) => {
      const fixture = createHostLifecycleFixture();
      const fatal = new Error('native worker failed');
      const outcome: TemporalWorkerRunResult =
        scenario === 'completed' ? { status: 'completed' } : { status: 'failed', error: fatal };
      if (scenario === 'immediate-failure') fixture.completion.resolve(outcome);
      const server = createOperationalServer({
        host: '127.0.0.1',
        port: 0,
        logger: { info() {} },
        monitor: fixture.monitor,
      });
      const serverStop = vi.spyOn(server, 'stop');
      const host = runTemporalWorkerHost({ ...fixture.options, operationalServer: server });
      const result = host.then(
        () => null,
        (error: unknown) => error
      );
      try {
        if (scenario !== 'immediate-failure') {
          await withDeadline(fixture.ready.promise);
          await expectReadiness(server, true);
          if (scenario === 'abort-and-failure') fixture.shutdown.abort();
          fixture.completion.resolve(outcome);
        }
        await withDeadline(fixture.stopping.promise);
        await expectReadiness(server, false);
        expect(serverStop).not.toHaveBeenCalled();
        fixture.releaseStop.resolve();
        expect(await withDeadline(result)).toBe(scenario === 'completed' ? null : fatal);
        expect(fixture.runtime.stop).toHaveBeenCalledTimes(1);
        expect(serverStop).toHaveBeenCalledTimes(1);
        if (scenario !== 'completed') {
          expect(fixture.monitor.getHealthSnapshot().lastErrorMessage).toBe(fatal.message);
        }
        if (scenario === 'immediate-failure') expect(fixture.onStarted).not.toHaveBeenCalled();
      } finally {
        fixture.shutdown.abort();
        fixture.completion.resolve(outcome);
        fixture.releaseStop.resolve();
        await result;
        await server.stop();
      }
    }
  );

  it.each(['ops', 'create', 'start'] as const)(
    'preserves both cleanup failures after abort at %s',
    async (checkpoint) => {
      const fixture = createHostLifecycleFixture();
      const runtimeFailure = new Error('runtime cleanup failed');
      const serverFailure = new Error('server cleanup failed');
      fixture.runtime.stop.mockImplementation(async () => {
        throw runtimeFailure;
      });
      fixture.operationalServer.stop.mockImplementation(async () => {
        throw serverFailure;
      });
      fixture.completion.resolve({ status: 'completed' });
      fixture.operationalServer.start.mockImplementation(async () => {
        if (checkpoint === 'ops') fixture.shutdown.abort();
      });
      fixture.runtime.start.mockImplementation(async () => {
        if (checkpoint === 'start') fixture.shutdown.abort();
      });
      const host = runTemporalWorkerHost({
        ...fixture.options,
        createRuntime: async () => {
          if (checkpoint === 'create') fixture.shutdown.abort();
          return fixture.runtime;
        },
      });
      const error = await host.then(
        () => null,
        (failure: unknown) => failure
      );
      if (checkpoint === 'ops') {
        expect(error).toBe(serverFailure);
        expect(fixture.runtime.stop).not.toHaveBeenCalled();
      } else {
        expect(error).toBeInstanceOf(AggregateError);
        expect((error as AggregateError).errors).toEqual([runtimeFailure, serverFailure]);
        expect(fixture.runtime.stop).toHaveBeenCalledTimes(1);
      }
      expect(fixture.operationalServer.stop).toHaveBeenCalledTimes(1);
    }
  );

  it('retains fatal AbortError and cleanup failure when shutdown races termination', async () => {
    const fixture = createHostLifecycleFixture();
    const fatal = new Error('fatal SDK abort');
    fatal.name = 'AbortError';
    const cleanupFailure = new Error('cleanup failed');
    fixture.runtime.stop.mockImplementation(async () => {
      throw cleanupFailure;
    });
    const host = runTemporalWorkerHost(fixture.options);
    const result = host.then(
      () => null,
      (error: unknown) => error
    );
    await withDeadline(fixture.ready.promise);
    fixture.shutdown.abort();
    fixture.completion.resolve({ status: 'failed', error: fatal });
    const error = await withDeadline(result);
    expect(error).toBeInstanceOf(AggregateError);
    expect((error as AggregateError).errors).toEqual([fatal, cleanupFailure]);
    expect(fixture.operationalServer.stop).toHaveBeenCalledTimes(1);
  });

  it('preserves native failure when startup throws AbortError after beginning a run', async () => {
    const fixture = createHostLifecycleFixture();
    const fatal = new Error('native run failed during startup');
    fixture.runtime.start.mockImplementation(async () => {
      fixture.completion.resolve({ status: 'failed', error: fatal });
      fixture.shutdown.abort();
      throw Object.assign(new Error('startup cancelled'), { name: 'AbortError' });
    });
    fixture.releaseStop.resolve();
    await expect(runTemporalWorkerHost(fixture.options)).rejects.toBe(fatal);
    expect(fixture.runtime.stop).toHaveBeenCalledTimes(1);
    expect(fixture.operationalServer.stop).toHaveBeenCalledTimes(1);
    expect(fixture.monitor.getHealthSnapshot().lastErrorMessage).toBe(fatal.message);
  });

  it('removes the abort listener when native completion wins', async () => {
    const fixture = createHostLifecycleFixture();
    const add = vi.spyOn(fixture.shutdown.signal, 'addEventListener');
    const remove = vi.spyOn(fixture.shutdown.signal, 'removeEventListener');
    fixture.releaseStop.resolve();
    const host = runTemporalWorkerHost(fixture.options);
    try {
      await withDeadline(fixture.ready.promise);
      fixture.completion.resolve({ status: 'completed' });
      await withDeadline(host);
      const subscription = add.mock.calls.find(([event]) => event === 'abort');
      expect(subscription).toBeDefined();
      expect(remove).toHaveBeenCalledWith('abort', subscription?.[1]);
    } finally {
      fixture.shutdown.abort();
      fixture.completion.resolve({ status: 'completed' });
      await host;
    }
  });

  it('rejects a successful startup without a native run and still closes resources', async () => {
    const fixture = createHostLifecycleFixture();
    fixture.runtime.getRunCompletion.mockReturnValue(null);
    fixture.releaseStop.resolve();
    const host = runTemporalWorkerHost(fixture.options);
    const result = host.then(
      () => null,
      (error: unknown) => error
    );
    try {
      const error = await withDeadline(result);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toBe('TEMPORAL_WORKER_RUN_NOT_STARTED');
      expect(fixture.onStarted).not.toHaveBeenCalled();
      expect(fixture.runtime.stop).toHaveBeenCalledTimes(1);
    } finally {
      fixture.shutdown.abort();
      fixture.completion.resolve({ status: 'completed' });
      await result;
    }
  });
});
const describeIfPg = process.env['DVT_PG_INTEGRATION'] === '1' ? describe : describe.skip;

describeIfPg('runTemporalWorkerHost DBT canary', () => {
  it(
    'runs a DBT-enabled workflow against Docker Postgres and exposes ready metrics',
    exerciseDbtWorker,
    120_000
  );
});

const describeIfLinuxPg =
  process.platform === 'linux' && process.env['DVT_PG_INTEGRATION'] === '1'
    ? describe
    : describe.skip;

describeIfLinuxPg('runTemporalWorkerHost signal canary', () => {
  it.each([
    {
      kind: 'graceful',
      title: 'drains an in-flight SDK activity after SIGTERM before closing runtime resources',
    },
    {
      kind: 'forced',
      title: 'propagates a real SDK forced shutdown failure and withdraws readiness',
    },
  ] as const)('$title', ({ kind }) => exerciseWorkerShutdown(kind), 120_000);
});
