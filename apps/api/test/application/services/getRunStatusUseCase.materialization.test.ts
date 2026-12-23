/** Verify metrics, trace and failure details from the authorized Run. */
import { describe, expect, it, vi } from 'vitest';

import { GetRunStatusUseCase } from '../../../src/application/services/getRunStatusUseCase.js';

import {
  queryContext,
  expectedOperationalIdentity,
  createStateStore,
  persistedEvent,
} from './getRunStatus.test-support.js';

function diagnosticsReader(planSha: string): { getPlanRecord: () => Promise<unknown> } {
  return {
    async getPlanRecord() {
      return {
        tenantId: 'tenant-a',
        projectId: 'proj-1',
        environmentId: 'env-1',
        planId: 'plan-1',
        planVersion: '1.0',
        schemaVersion: '1.0',
        contractVersion: '1.0.0',
        canonicalHash: planSha,
        canonicalPlanJson: JSON.stringify({
          metadata: {
            planId: 'plan-1',
            planVersion: '1.0',
            schemaVersion: '1.0',
            contractVersion: '1.0.0',
            inputHashSha256: 'b'.repeat(64),
            createdAtIso: '2026-04-08T10:00:00.000Z',
            ownership: {
              tenantId: 'tenant-a',
              projectId: 'proj-1',
              environmentId: 'env-1',
            },
          },
          steps: [],
        }),
        sourceRef: 'plan://persisted/plan-1',
        state: 'ACTIVE' as const,
        createdAtIso: '2026-04-08T10:00:00.000Z',
        updatedAtIso: '2026-04-08T10:00:00.000Z',
      };
    },
  };
}

function failedEngine(): Record<string, unknown> {
  return {
    async getRunStatus() {
      return {
        runId: 'provider-run-1',
        status: 'FAILED' as const,
        startedAt: '2026-04-08T10:00:00.000Z',
        completedAt: '2026-04-08T10:00:10.000Z',
        execution: {
          failure: {
            stepId: 'step-load',
            reason: 'SINK_WRITE_FAILED',
            failedAt: '2026-04-08T10:00:09.000Z',
          },
        },
      };
    },
    async getRunEnrichment() {
      throw new Error('should not be called');
    },
  };
}

describe('GetRunStatusUseCase materialization and diagnostics', () => {
  it('omits materialization evidence from failed caller-visible status snapshots', async () => {
    const engine = {
      async getRunStatus() {
        return {
          runId: 'provider-run-1',
          status: 'FAILED' as const,
          execution: {
            activeStepId: 'step-evidence',
            failure: {
              stepId: 'step-transform',
              reason: 'SINK_WRITE_FAILED',
              message: 'duplicate key value violates unique constraint',
              failedAt: '2026-04-08T10:00:03.000Z',
            },
            materialization: {
              executor: 'postgres' as const,
              environmentId: 'env-1',
              sinkTable: 'analytics.orders_daily',
              rowsWritten: 42,
              startedAt: '2026-04-08T10:00:00.000Z',
              completedAt: '2026-04-08T10:00:04.000Z',
              durationMs: 4000,
            },
          },
        };
      },
      async getRunEnrichment() {
        throw new Error('should not be called');
      },
    };

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never,
      {
        recordSnapshotStalenessResult: vi.fn(),
        recordSnapshotStalenessFallback: vi.fn(),
      } as never
    );

    const result = await useCase.execute(
      { runId: 'run-1', enriched: false },
      queryContext as never
    );

    expect(result).toMatchObject({
      ...expectedOperationalIdentity,
      status: 'FAILED',
      snapshotStaleness: 'FRESH',
      execution: {
        activeStepId: 'step-evidence',
        failure: {
          stepId: 'step-transform',
          reason: 'SINK_WRITE_FAILED',
        },
      },
    });
    expect(result.execution?.materialization).toBeUndefined();
    expect(result.materialization).toBeUndefined();
  });

  it('returns materialization evidence on completed caller-visible status snapshots', async () => {
    const engine = {
      async getRunStatus() {
        return {
          runId: 'provider-run-1',
          status: 'COMPLETED' as const,
          execution: {
            materialization: {
              executor: 'postgres' as const,
              environmentId: 'env-1',
              sinkTable: 'analytics.orders_daily',
              rowsWritten: 42,
              startedAt: '2026-04-08T10:00:00.000Z',
              completedAt: '2026-04-08T10:00:04.000Z',
              durationMs: 4000,
            },
          },
        };
      },
      async getRunEnrichment() {
        throw new Error('should not be called');
      },
    };

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never,
      {
        recordSnapshotStalenessResult: vi.fn(),
        recordSnapshotStalenessFallback: vi.fn(),
      } as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      ...expectedOperationalIdentity,
      status: 'COMPLETED',
      snapshotStaleness: 'FRESH',
      execution: {
        materialization: {
          executor: 'postgres',
          sinkTable: 'analytics.orders_daily',
          rowsWritten: 42,
        },
      },
      materialization: {
        executor: 'postgres',
        sinkTable: 'analytics.orders_daily',
        rowsWritten: 42,
      },
    });
  });

  it('projects run diagnostics with trace and log pointers from the run read model', async () => {
    const planSha = 'd'.repeat(64);
    const engine = failedEngine();
    const stateStore = {
      ...createStateStore(),
      async listEvents() {
        return [
          {
            ...persistedEvent('run-started', 'RunStarted', 1, '00:00', { logical: 2, engine: 4 }),
            payload: {
              executor: 'postgres',
            },
          },
          {
            ...persistedEvent('step-failed', 'StepFailed', 2, '00:09', { logical: 2, engine: 4 }),
            stepId: 'step-load',
            payload: {
              reason: 'SINK_WRITE_FAILED',
            },
          },
        ];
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
      diagnosticsReader(planSha) as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      diagnostics: {
        runId: 'provider-run-1',
        planId: 'plan-1',
        planSha,
        stepId: 'step-load',
        attemptId: '2',
        adapter: 'temporal',
        durationMs: 10000,
        status: 'FAILED',
        errorCode: 'SINK_WRITE_FAILED',
        pointers: [
          {
            kind: 'trace',
            label: 'Trace query',
            value: expect.stringContaining('runId=provider-run-1'),
          },
          {
            kind: 'log',
            label: 'Log query',
            value: expect.stringContaining('planId=plan-1'),
          },
        ],
      },
    });
  });
});
