/** Keep historical outcomes isolated by logical attempt and retain explicit Git identity. */
import { describe, expect, it, vi } from 'vitest';

import { GetRunStatusUseCase } from '../../../src/application/services/getRunStatusUseCase.js';

import {
  gitPlanReader,
  queryContext,
  expectedOperationalIdentity,
  createStateStore,
  persistedEvent,
  statusEngine,
} from './getRunStatus.test-support.js';

const completedStepEvents = [
  {
    ...persistedEvent('run-started', 'RunStarted', 1, '00:00'),
    payload: {
      executor: 'postgres',
    },
  },
  {
    ...persistedEvent('step-completed', 'StepCompleted', 2, '00:05'),
    stepId: 'step-evidence',
    payload: {
      resultEvidence: {
        executor: 'postgres',
        environmentId: 'env-1',
        sinkTable: 'analytics.orders_daily',
        rowsWritten: 42,
        startedAt: '2026-04-08T10:00:02.000Z',
        completedAt: '2026-04-08T10:00:05.000Z',
        durationMs: 3000,
      },
    },
  },
];

const failedStepEvents = [
  {
    ...persistedEvent('step-failed', 'StepFailed', 3, '00:09'),
    stepId: 'step-load',
    payload: {
      reason: 'SINK_WRITE_FAILED',
      message: 'duplicate key value violates unique constraint',
    },
  },
  {
    ...persistedEvent('run-failed', 'RunFailed', 4, '00:10'),
    payload: {
      reason: 'STEP_FAILURE',
      executor: 'postgres',
      message: 'PERMANENT_STEP_ERROR:step-load',
    },
  },
];

const retriedStepEvents = [
  {
    ...persistedEvent('old-step-completed', 'StepCompleted', 1, '01:05'),
    stepId: 'step-old-sink',
    payload: {
      resultEvidence: {
        executor: 'postgres',
        environmentId: 'env-1',
        sinkTable: 'analytics.old_attempt',
        rowsWritten: 42,
        startedAt: '2026-04-08T10:01:00.000Z',
        completedAt: '2026-04-08T10:01:05.000Z',
        durationMs: 5000,
      },
    },
  },
  {
    ...persistedEvent('old-run-failed', 'RunFailed', 2, '01:06'),
    payload: {
      reason: 'STEP_FAILURE',
      executor: 'postgres',
      message: 'PERMANENT_STEP_ERROR:step-old-sink',
    },
  },
  {
    ...persistedEvent('current-run-started', 'RunStarted', 3, '05:00', { logical: 2, engine: 2 }),
    payload: {
      executor: 'postgres',
    },
  },
  {
    ...persistedEvent('current-step-started', 'StepStarted', 4, '05:01', { logical: 2, engine: 2 }),
    stepId: 'step-transform',
    payload: {},
  },
];

const emptyRetryEvents = [
  {
    ...persistedEvent('old-step-completed', 'StepCompleted', 1, '01:05'),
    stepId: 'step-old-sink',
    payload: {
      resultEvidence: {
        executor: 'postgres',
        environmentId: 'env-1',
        sinkTable: 'analytics.old_attempt',
        rowsWritten: 42,
        startedAt: '2026-04-08T10:01:00.000Z',
        completedAt: '2026-04-08T10:01:05.000Z',
        durationMs: 5000,
      },
    },
  },
  {
    ...persistedEvent('current-run-started', 'RunStarted', 2, '09:00', { logical: 2, engine: 2 }),
    payload: {
      executor: 'postgres',
    },
  },
  {
    ...persistedEvent('current-run-completed', 'RunCompleted', 3, '10:00', {
      logical: 2,
      engine: 2,
    }),
    payload: {
      executor: 'postgres',
    },
  },
];

const oldPayloadEvents = [
  {
    ...persistedEvent('step-completed', 'StepCompleted', 1, '10:00'),
    stepId: 'step-evidence',
    payload: {
      materialization: {
        executor: 'postgres',
        environmentId: 'env-1',
        sinkTable: 'analytics.legacy_shape',
        rowsWritten: 42,
        startedAt: '2026-04-08T10:09:55.000Z',
        completedAt: '2026-04-08T10:10:00.000Z',
        durationMs: 5000,
      },
    },
  },
];

describe('GetRunStatusUseCase event projection', () => {
  it('derives executor, currentStepId, and materialization evidence from plan and events', async () => {
    const engine = statusEngine('RUNNING');
    const stateStore = {
      ...createStateStore(),
      async getSnapshot() {
        return {
          schemaVersion: 1,
          runId: 'run-1',
          status: 'RUNNING' as const,
          paused: false,
          cancelling: false,
          startedAt: '2026-04-08T10:00:00.000Z',
          steps: {
            'step-transform': {
              status: 'RUNNING' as const,
              startedAt: '2026-04-08T10:00:01.000Z',
              attempts: 1,
            },
          },
        };
      },
      async listEvents() {
        return completedStepEvents;
      },
    };

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      stateStore as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never,
      undefined,
      gitPlanReader as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      ...expectedOperationalIdentity,
      status: 'RUNNING',
      currentStepId: 'step-transform',
      provenance: {
        persistedPlan: {
          planRecordId: '9'.repeat(64),
          planVersion: '1.0',
          sourceRef: 'plan://persisted/plan-1',
          canonicalPlanSha256: 'a'.repeat(64),
        },
        authoring: {
          graphArtifact: {
            repo: 'acme/warehouse',
            path: 'graphs/orders.flow.yaml',
          },
          sqlArtifact: {
            repo: 'acme/warehouse',
            path: 'models/orders_daily.sql',
          },
        },
      },
    });
  });

  it('derives failedStepId and errorReason from failure events', async () => {
    const engine = statusEngine('FAILED', '2026-04-08T10:00:10.000Z');
    const stateStore = {
      ...createStateStore(),
      async getSnapshot() {
        return {
          schemaVersion: 1,
          runId: 'run-1',
          status: 'FAILED' as const,
          paused: false,
          cancelling: false,
          startedAt: '2026-04-08T10:00:00.000Z',
          completedAt: '2026-04-08T10:00:10.000Z',
          steps: {
            'step-load': {
              status: 'FAILED' as const,
              startedAt: '2026-04-08T10:00:04.000Z',
              completedAt: '2026-04-08T10:00:09.000Z',
              attempts: 1,
            },
          },
        };
      },
      async listEvents() {
        return failedStepEvents;
      },
    };

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      stateStore as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      status: 'FAILED',
      executor: 'postgres',
      failedStepId: 'step-load',
      errorReason: 'SINK_WRITE_FAILED',
    });
  });

  it('ignores stale failure and materialization evidence from prior logical attempts', async () => {
    const engine = statusEngine('RUNNING');
    const stateStore = {
      ...createStateStore(),
      async getSnapshot() {
        return {
          schemaVersion: 1,
          runId: 'run-1',
          status: 'RUNNING' as const,
          paused: false,
          cancelling: false,
          startedAt: '2026-04-08T10:00:00.000Z',
          steps: {
            'step-transform': {
              status: 'RUNNING' as const,
              startedAt: '2026-04-08T10:05:01.000Z',
              attempts: 1,
            },
          },
        };
      },
      async listEvents() {
        return retriedStepEvents;
      },
    };

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      stateStore as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      status: 'RUNNING',
      currentStepId: 'step-transform',
    });

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.not.toMatchObject({
      errorReason: 'STEP_FAILURE',
      failedStepId: 'step-old-sink',
      materialization: expect.anything(),
    });
  });

  it('does not leak old-attempt materialization into a later completed attempt without evidence', async () => {
    const engine = statusEngine('COMPLETED', '2026-04-08T10:10:00.000Z');
    const stateStore = {
      ...createStateStore(),
      async getSnapshot() {
        return {
          schemaVersion: 1,
          runId: 'run-1',
          status: 'COMPLETED' as const,
          paused: false,
          cancelling: false,
          startedAt: '2026-04-08T10:00:00.000Z',
          completedAt: '2026-04-08T10:10:00.000Z',
          steps: {},
        };
      },
      async listEvents() {
        return emptyRetryEvents;
      },
    };

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      stateStore as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      status: 'COMPLETED',
    });

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.not.toMatchObject({
      materialization: expect.anything(),
      errorReason: expect.anything(),
      failedStepId: expect.anything(),
    });
  });

  it('ignores legacy StepCompleted materialization payloads when snapshot evidence is absent', async () => {
    const engine = statusEngine('COMPLETED', '2026-04-08T10:10:00.000Z');
    const stateStore = {
      ...createStateStore(),
      async getSnapshot() {
        return {
          schemaVersion: 1,
          runId: 'run-1',
          status: 'COMPLETED' as const,
          paused: false,
          cancelling: false,
          startedAt: '2026-04-08T10:00:00.000Z',
          completedAt: '2026-04-08T10:10:00.000Z',
          steps: {},
        };
      },
      async listEvents() {
        return oldPayloadEvents;
      },
    };

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      stateStore as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      ...expectedOperationalIdentity,
      status: 'COMPLETED',
    });

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.not.toMatchObject({
      materialization: expect.anything(),
    });
  });
});
