import { join } from 'node:path';

import type { TemporalWorkerHostConfig, TemporalWorkerRunResult } from '@dvt/adapter-temporal';
import { LOAD_OBJECT_FILE_TO_POSTGRES_STEP_KIND } from '@dvt/contracts';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import { loadEnv, type Env } from '../../src/plugins/env.js';
import { createTemporalWorkerRuntime } from '../../src/runtime/createTemporalWorkerRuntime.js';
import { resolveTemporalWorkerRunExecutionContextReaderOptions } from '../../src/runtime/temporalWorkerRuntimeResources.js';

const { mockNativeConnectionConnect } = vi.hoisted(() => ({
  mockNativeConnectionConnect: vi.fn(),
}));

vi.mock('@temporalio/worker', () => ({
  NativeConnection: {
    connect: mockNativeConnectionConnect,
  },
}));

describe('createTemporalWorkerRuntime', () => {
  beforeEach(() => {
    mockNativeConnectionConnect.mockReset();
  });

  it('delegates the exact native completion without inventing a runtime outcome', async () => {
    const fixture = createRuntimeFixture();
    const runtime = await createTemporalWorkerRuntime(
      createEnv(),
      { info() {}, error() {} },
      {
        stateStoreFactory: () => fixture.stateStore,
        hostFactory: () => fixture.host,
        connectionFactory: async () => fixture.connection,
      }
    );
    expect(runtime.getRunCompletion()).toBeNull();
    const failure = new Error('native terminal failure');
    const completion = Promise.resolve<TemporalWorkerRunResult>({
      status: 'failed',
      error: failure,
    });
    fixture.host.getRunCompletion.mockReturnValue(completion);
    await runtime.start();
    expect(runtime.getRunCompletion()).toBe(completion);
    await runtime.stop();
    expect(runtime.getRunCompletion()).toBe(completion);
    expect(await completion).toEqual({ status: 'failed', error: failure });
  });

  it.each(['before-start', 'after-start', 'failed-stop', 'stopping'] as const)(
    'rejects start once stop begins: %s',
    async (scenario) => {
      const fixture = createRuntimeFixture();
      const runtime = await createTemporalWorkerRuntime(
        createEnv(),
        { info() {}, error() {} },
        {
          stateStoreFactory: () => fixture.stateStore,
          hostFactory: () => fixture.host,
          connectionFactory: async () => fixture.connection,
        }
      );
      let releaseStop!: () => void;
      const stopped = new Promise<void>((resolve) => {
        releaseStop = resolve;
      });
      const stopFailure = new Error('stop failed');
      if (scenario !== 'before-start') await runtime.start();
      if (scenario === 'failed-stop') fixture.hostShutdown.mockRejectedValue(stopFailure);
      if (scenario === 'stopping') fixture.hostShutdown.mockImplementation(async () => stopped);
      const stop = runtime.stop().then(
        () => null,
        (error: unknown) => error
      );
      try {
        if (scenario !== 'stopping') await stop;
        await expect(runtime.start()).rejects.toThrow('TEMPORAL_WORKER_RUNTIME_STOPPED');
        expect(fixture.hostStart).toHaveBeenCalledTimes(scenario === 'before-start' ? 0 : 1);
      } finally {
        releaseStop();
        await stop;
      }
      expect(fixture.closeStateStore).toHaveBeenCalledTimes(1);
    }
  );

  it('wires reader, runner, host, and connection when DBT is enabled', async () => {
    const fixture = createRuntimeFixture();
    const probe = vi.fn(async () => undefined);
    const runner = {
      execute: vi.fn(async (input) => ({
        stepId: input.step.stepId,
        status: 'COMPLETED' as const,
      })),
    };
    let capturedConfig: TemporalWorkerHostConfig | undefined;

    const runtime = await createTemporalWorkerRuntime(
      createEnv({
        DVT_TEMPORAL_ACTIVITY_SLOTS: 3,
        DVT_TEMPORAL_DBT_ENABLED: true,
        DVT_TEMPORAL_WORKER_RUN_MIGRATIONS: true,
        DVT_DBT_BUNDLE_STORE_BACKEND: 's3',
        DVT_DBT_BUNDLE_S3_BUCKET: 'bundle-bucket',
      }),
      { info() {}, error() {} },
      {
        stateStoreFactory: () => fixture.stateStore,
        connectionFactory: async () => fixture.connection,
        dbtAvailabilityProbe: probe,
        bundleReaderFactory: () => ({
          read: vi.fn(async (_ref, _options) => new Uint8Array()),
        }),
        dbtPluginRunnerFactory: () => runner,
        hostFactory: (config) => {
          capturedConfig = config;
          return fixture.host;
        },
      }
    );

    await runtime.start();
    await runtime.stop();

    expect(capturedConfig?.activitySlots).toBe(3);
    expect(probe).toHaveBeenCalledWith('dbt');
    expect(fixture.migrate).toHaveBeenCalledTimes(1);
    expect(fixture.hostStart).toHaveBeenCalledWith(fixture.connection);
    expect(fixture.hostShutdown).toHaveBeenCalledTimes(1);
    expect(fixture.connection.close).toHaveBeenCalledTimes(1);
    expect(fixture.closeStateStore).toHaveBeenCalledTimes(1);
    expect(capturedConfig?.activityDeps).not.toHaveProperty('runExecutionContextReader');
    expect(capturedConfig?.activityDeps).not.toHaveProperty('dbtPluginRunner');
    expect(capturedConfig?.stepActivitiesByKind?.get('DBT_MODEL')).toBeDefined();
    expect(runtime.getRunStateCircuitSnapshot().state).toBe('closed');
  });

  it('does not run migrations by default', async () => {
    const fixture = createRuntimeFixture();

    const runtime = await createTemporalWorkerRuntime(
      createEnv(),
      { info() {}, error() {} },
      {
        stateStoreFactory: () => fixture.stateStore,
        connectionFactory: async () => fixture.connection,
        hostFactory: () => fixture.host,
      }
    );

    await runtime.start();
    await runtime.stop();

    expect(fixture.migrate).not.toHaveBeenCalled();
    expect(fixture.hostStart).toHaveBeenCalledWith(fixture.connection);
  });

  it('joins concurrent stops and closes owned resources once after the host drains', async () => {
    const fixture = createRuntimeFixture();
    const closeOrder: string[] = [];
    let releaseDrain!: () => void;
    const drained = new Promise<void>((resolve) => {
      releaseDrain = resolve;
    });
    const shutdownEntered = new Promise<void>((resolve) => {
      fixture.hostShutdown.mockImplementation(async () => {
        resolve();
        await drained;
        closeOrder.push('host');
      });
    });
    fixture.connection.close.mockImplementation(async () => {
      closeOrder.push('connection');
    });
    fixture.closeStateStore.mockImplementation(async () => {
      closeOrder.push('stateStore');
    });
    const runtime = await createTemporalWorkerRuntime(
      createEnv(),
      { info() {}, error() {} },
      {
        stateStoreFactory: () => fixture.stateStore,
        connectionFactory: async () => fixture.connection,
        hostFactory: () => fixture.host,
      }
    );
    await runtime.start();

    const settled = vi.fn();
    const firstStop = runtime.stop().then(settled);
    const secondStop = runtime.stop().then(settled);
    await shutdownEntered;

    expect(fixture.hostShutdown).toHaveBeenCalledTimes(1);
    expect(fixture.connection.close).not.toHaveBeenCalled();
    expect(fixture.closeStateStore).not.toHaveBeenCalled();
    expect(settled).not.toHaveBeenCalled();

    releaseDrain();
    await Promise.all([firstStop, secondStop]);

    expect(settled).toHaveBeenCalledTimes(2);
    expect(fixture.hostShutdown).toHaveBeenCalledTimes(1);
    expect(fixture.connection.close).toHaveBeenCalledTimes(1);
    expect(fixture.closeStateStore).toHaveBeenCalledTimes(1);
    expect(closeOrder).toEqual(['host', 'connection', 'stateStore']);
  });

  it('connects with the canonical nested Temporal address when no connection factory is provided', async () => {
    const fixture = createRuntimeFixture();
    mockNativeConnectionConnect.mockResolvedValue(fixture.connection);

    const runtime = await createTemporalWorkerRuntime(
      createEnv({
        TEMPORAL_ADDRESS: 'canonical-temporal:7233',
      }),
      { info() {}, error() {} },
      {
        stateStoreFactory: () => fixture.stateStore,
        hostFactory: () => fixture.host,
      }
    );

    await runtime.start();
    await runtime.stop();

    expect(mockNativeConnectionConnect).toHaveBeenCalledWith({
      address: 'canonical-temporal:7233',
    });
    expect(fixture.hostStart).toHaveBeenCalledWith(fixture.connection);
    expect(fixture.connection.close).toHaveBeenCalledTimes(1);
  });

  it('does not require DBT wiring when DBT support is disabled', async () => {
    const fixture = createRuntimeFixture();
    const probe = vi.fn(async () => undefined);
    let capturedConfig: TemporalWorkerHostConfig | undefined;

    const runtime = await createTemporalWorkerRuntime(
      createEnv(),
      { info() {}, error() {} },
      {
        stateStoreFactory: () => fixture.stateStore,
        connectionFactory: async () => fixture.connection,
        dbtAvailabilityProbe: probe,
        hostFactory: (config) => {
          capturedConfig = config;
          return fixture.host;
        },
      }
    );

    await runtime.start();
    await runtime.stop();

    expect(probe).not.toHaveBeenCalled();
    expect(capturedConfig?.activityDeps).not.toHaveProperty('dbtPluginRunner');
    expect(capturedConfig?.stepActivitiesByKind?.get('DBT_MODEL')).toBeUndefined();
  });

  it('creates and closes PostgreSQL resources only for enabled object-file ingestion', async () => {
    const fixture = createRuntimeFixture();
    const closePostgresCapability = vi.fn(async () => undefined);
    let capturedConfig: TemporalWorkerHostConfig | undefined;
    const runtimeOptions = {
      stateStoreFactory: () => fixture.stateStore,
      connectionFactory: async () => fixture.connection,
      hostFactory: (config) => {
        capturedConfig = config;
        return fixture.host;
      },
      objectFileReaderFactory: () => ({ read: vi.fn() }),
      postgresObjectFileLoadingCapabilityFactory: () => ({
        load: vi.fn(async (input) => ({
          rowsWritten: input.rows.length,
          publicationOutcome: 'created' as const,
          targetSchema: 'staging_scope_test',
          targetRelation: input.relation,
        })),
        close: closePostgresCapability,
      }),
    } satisfies Parameters<typeof createTemporalWorkerRuntime>[2];

    const runtime = await createTemporalWorkerRuntime(
      createEnv({
        DVT_TEMPORAL_OBJECT_FILE_POSTGRES_ENABLED: true,
        DVT_OBJECT_FILE_SOURCE_CREDENTIAL_REF: 'object-source',
        DVT_OBJECT_FILE_POSTGRES_TARGET_CREDENTIAL_REF: 'postgres-target',
      }),
      { info() {}, error() {} },
      runtimeOptions
    );

    await runtime.start();
    await runtime.stop();

    expect(
      capturedConfig?.stepActivitiesByKind?.get(LOAD_OBJECT_FILE_TO_POSTGRES_STEP_KIND)
    ).toBeDefined();
    expect(closePostgresCapability).toHaveBeenCalledTimes(1);
  });

  it('registers the DVT PostgreSQL workload only when its governed profile is enabled', async () => {
    const fixture = createRuntimeFixture();
    let capturedConfig: TemporalWorkerHostConfig | undefined;
    const runtime = await createTemporalWorkerRuntime(
      createEnv({
        DVT_TEMPORAL_DVT_POSTGRES_ENABLED: true,
        DVT_POSTGRES_CREDENTIAL_BINDINGS:
          '{"postgres:warehouse-a":"postgresql://dvt:dvt@localhost:5432/dvt"}',
      }),
      { info() {}, error() {} },
      {
        stateStoreFactory: () => fixture.stateStore,
        runExecutionContextReaderFactory: () => ({ resolve: vi.fn() }),
        connectionFactory: async () => fixture.connection,
        hostFactory: (config) => {
          capturedConfig = config;
          return fixture.host;
        },
      }
    );

    await runtime.start();
    await runtime.stop();

    expect(
      capturedConfig?.stepActivitiesByKind?.get('DVT_POSTGRES_OPERATIONAL_WORKLOAD')
    ).toBeDefined();
  });

  it('binds production run-context reads to the same configured file store', () => {
    expect(
      resolveTemporalWorkerRunExecutionContextReaderOptions(
        createEnv({
          NODE_ENV: 'production',
          DVT_DBT_BUNDLE_STORE_BACKEND: 'file',
          DVT_DBT_BUNDLE_FILE_ROOT: '/shared/dbt-bundles',
        })
      )
    ).toEqual({ nodeEnv: 'production', fileReadRoot: '/shared/dbt-bundles' });

    expect(
      resolveTemporalWorkerRunExecutionContextReaderOptions(
        createEnv({
          NODE_ENV: 'production',
          DVT_WORKSPACE_FILES_ROOT: '/shared/workspaces',
        })
      )
    ).toEqual({
      nodeEnv: 'production',
      fileReadRoot: join('/shared/workspaces', '.dvt', 'run-context-artifacts'),
    });
  });

  it.each([
    {
      backend: 's3' as const,
      overrides: {
        DVT_DBT_BUNDLE_STORE_BACKEND: 's3' as const,
        DVT_DBT_BUNDLE_S3_BUCKET: undefined,
      },
      expectedMessage: 'DVT_DBT_BUNDLE_S3_BUCKET is required when DVT_DBT_BUNDLE_STORE_BACKEND=s3',
    },
    {
      backend: 'file' as const,
      overrides: {
        DVT_DBT_BUNDLE_STORE_BACKEND: 'file' as const,
        DVT_DBT_BUNDLE_FILE_ROOT: undefined,
      },
      expectedMessage:
        'DVT_DBT_BUNDLE_FILE_ROOT is required when DVT_DBT_BUNDLE_STORE_BACKEND=file',
    },
  ])(
    'fails fast when DBT $backend bundle store configuration is incomplete',
    async ({ overrides, expectedMessage }) => {
      const fixture = createRuntimeFixture();

      await expect(
        createTemporalWorkerRuntime(
          createEnv({
            DVT_TEMPORAL_DBT_ENABLED: true,
            ...overrides,
          }),
          { info() {}, error() {} },
          {
            stateStoreFactory: () => fixture.stateStore,
            connectionFactory: async () => fixture.connection,
            hostFactory: () => fixture.host,
          }
        )
      ).rejects.toThrow(expectedMessage);

      expect(fixture.hostStart).not.toHaveBeenCalled();
    }
  );

  it('wires the configured continue-as-new payload budget into Temporal host config', async () => {
    const fixture = createRuntimeFixture();
    let capturedConfig: TemporalWorkerHostConfig | undefined;

    const runtime = await createTemporalWorkerRuntime(
      createEnv({
        TEMPORAL_MAX_CONTINUE_AS_NEW_PAYLOAD_BYTES: '64000',
      }),
      { info() {}, error() {} },
      {
        stateStoreFactory: () => fixture.stateStore,
        connectionFactory: async () => fixture.connection,
        hostFactory: (config) => {
          capturedConfig = config;
          return fixture.host;
        },
      }
    );

    await runtime.start();
    await runtime.stop();

    expect(capturedConfig?.temporalConfig.workflowBudget.maxContinueAsNewPayloadBytes).toBe(64000);
  });

  it('fails fast when startup is already aborted', async () => {
    const fixture = createRuntimeFixture();
    const shutdown = new globalThis.AbortController();
    shutdown.abort();

    const runtime = await createTemporalWorkerRuntime(
      createEnv({
        DVT_TEMPORAL_WORKER_RUN_MIGRATIONS: true,
      }),
      { info() {}, error() {} },
      {
        stateStoreFactory: () => fixture.stateStore,
        connectionFactory: async () => fixture.connection,
        hostFactory: () => fixture.host,
      }
    );

    await expect(runtime.start(shutdown.signal)).rejects.toThrow(/startup aborted/);
    await runtime.stop();

    expect(fixture.abortPendingOperations).toHaveBeenCalledTimes(1);
    expect(fixture.migrate).not.toHaveBeenCalled();
    expect(fixture.hostStart).not.toHaveBeenCalled();
    expect(fixture.connection.close).not.toHaveBeenCalled();
  });
});

function createEnv(overrides: Partial<Env> = {}): Env {
  const env = loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://localhost/dvt',
    TEMPORAL_ADDRESS: 'temporal:7233',
    TEMPORAL_NAMESPACE: 'default',
    TEMPORAL_TASK_QUEUE: 'dvt-temporal',
    DVT_DBT_WORKDIR_ROOT: '/tmp/dvt',
  });
  return { ...env, ...overrides };
}

function createRuntimeFixture(): {
  abortPendingOperations: Mock;
  closeStateStore: Mock;
  connection: { close: Mock };
  host: {
    start: Mock;
    shutdown: Mock;
    getRunCompletion: ReturnType<typeof vi.fn<() => Promise<TemporalWorkerRunResult> | null>>;
  };
  hostShutdown: Mock;
  hostStart: Mock;
  migrate: Mock;
  stateStore: {
    migrate: Mock;
    close: Mock;
    abortPendingOperations: Mock;
    bootstrapRunTx: Mock;
    appendAndEnqueueTx: Mock;
  };
} {
  const migrate = vi.fn(async () => undefined);
  const closeStateStore = vi.fn(async () => undefined);
  const abortPendingOperations = vi.fn(() => undefined);
  const stateStore = {
    migrate,
    close: closeStateStore,
    abortPendingOperations,
    bootstrapRunTx: vi.fn(async () => ({ appended: [], deduped: [], lastSeq: 0 })),
    appendAndEnqueueTx: vi.fn(async () => ({ appended: [], deduped: [], lastSeq: 0 })),
  };
  const connection = { close: vi.fn(async () => undefined) };
  const hostStart = vi.fn(async () => undefined);
  const hostShutdown = vi.fn(async () => undefined);
  const host = {
    start: hostStart,
    shutdown: hostShutdown,
    getRunCompletion: vi.fn<() => Promise<TemporalWorkerRunResult> | null>(() => null),
  };

  return {
    abortPendingOperations,
    closeStateStore,
    connection,
    host,
    hostShutdown,
    hostStart,
    migrate,
    stateStore,
  };
}
