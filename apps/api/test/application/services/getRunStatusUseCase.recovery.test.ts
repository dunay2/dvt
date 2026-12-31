/** Cover snapshot read failures and the availability of recovery commands. */
import { describe, expect, it, vi } from 'vitest';

import { GetRunStatusUseCase } from '../../../src/application/services/getRunStatusUseCase.js';

import {
  registeredTargetAdapterRegistry,
  queryContext,
  createStateStore,
} from './getRunStatus.test-support.js';

function failedEngine(): Record<string, unknown> {
  return {
    getRunStatus: vi.fn().mockResolvedValue({ runId: 'provider-run-1', status: 'FAILED' }),
    getRunEnrichment: vi.fn(),
  };
}

function storedPlan(getStoredPlanRef: ReturnType<typeof vi.fn>): Record<string, unknown> {
  return {
    getPlanRecord: vi.fn().mockResolvedValue(undefined),
    getStoredPlanRef,
    getStoredPlanValidationRecord: vi.fn(),
    fetchStoredPlanArtifact: vi.fn(),
    fetchStoredPlanArtifactForValidation: vi.fn(),
  };
}

describe('GetRunStatusUseCase recovery and read failures', () => {
  it('skips full event history read when a workflow snapshot is available', async () => {
    const engine = {
      async getRunStatus() {
        return {
          runId: 'provider-run-1',
          status: 'RUNNING' as const,
        };
      },
      async getRunEnrichment() {
        throw new Error('should not be called');
      },
    };

    const stateStore = createStateStore();
    stateStore.getSnapshot.mockResolvedValue({
      schemaVersion: 1,
      runId: 'run-1',
      status: 'RUNNING',
      paused: false,
      cancelling: false,
      steps: {
        'step-current': {
          status: 'RUNNING',
          attempts: 1,
          startedAt: '2026-04-08T10:05:01.000Z',
        },
      },
    });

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
      currentStepId: 'step-current',
    });
    expect(stateStore.listEvents).not.toHaveBeenCalled();
  });

  it.each(['getSnapshot', 'listEvents'] as const)(
    'propagates unexpected state-store %s failures',
    async (operation) => {
      const engine = {
        async getRunStatus() {
          return {
            runId: 'provider-run-1',
            status: 'RUNNING' as const,
          };
        },
        async getRunEnrichment() {
          throw new Error('should not be called');
        },
      };
      const stateStore = createStateStore();
      const storageFailure = new Error(`${operation} backend unavailable`);
      stateStore[operation].mockRejectedValue(storageFailure);
      const useCase = new GetRunStatusUseCase(
        engine as never,
        engine as never,
        stateStore as never,
        { isSnapshotStale: vi.fn().mockResolvedValue(false) } as never
      );

      await expect(
        useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
      ).rejects.toBe(storageFailure);
    }
  );

  it('propagates unexpected plan-record failures', async () => {
    const engine = {
      async getRunStatus() {
        return {
          runId: 'provider-run-1',
          status: 'RUNNING' as const,
        };
      },
      async getRunEnrichment() {
        throw new Error('should not be called');
      },
    };

    const stateStore = createStateStore();
    const planStoreFailure = new Error('plan store unavailable');

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      stateStore as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never,
      undefined,
      {
        getPlanRecord: vi.fn().mockRejectedValue(planStoreFailure),
      }
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).rejects.toBe(planStoreFailure);
  });

  it('propagates unexpected stored-plan reference failures', async () => {
    const engine = failedEngine();
    const planStoreFailure = new Error('stored plan reference unavailable');
    const planStore = storedPlan(vi.fn().mockRejectedValue(planStoreFailure));
    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      { isSnapshotStale: vi.fn().mockResolvedValue(false) } as never,
      undefined,
      planStore as never,
      undefined,
      undefined,
      { fetchAndValidate: vi.fn().mockResolvedValue({}) } as never,
      registeredTargetAdapterRegistry as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).rejects.toBe(planStoreFailure);
  });

  it('does not advertise recovery when the stored source plan fails integrity validation', async () => {
    const engine = failedEngine();
    const planRef = { planId: 'plan-1' };
    const planStore = storedPlan(vi.fn().mockResolvedValue(planRef));
    const planIntegrityValidator = {
      fetchAndValidate: vi.fn().mockRejectedValue(new Error('PLAN_INTEGRITY_VALIDATION_FAILED')),
    };
    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      { isSnapshotStale: vi.fn().mockResolvedValue(false) } as never,
      undefined,
      planStore as never,
      undefined,
      undefined,
      planIntegrityValidator as never,
      registeredTargetAdapterRegistry as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      status: 'FAILED',
      controls: {
        recover: { available: false, reason: 'source_plan_unavailable' },
      },
    });
    expect(planStore.getStoredPlanRef).toHaveBeenCalledWith({
      tenantId: 'tenant-a',
      projectId: 'proj-1',
      environmentId: 'env-1',
      planId: 'plan-1',
    });
    expect(planIntegrityValidator.fetchAndValidate).toHaveBeenCalledWith(
      {
        tenantId: 'tenant-a',
        projectId: 'proj-1',
        environmentId: 'env-1',
        planRef,
      },
      planStore
    );
  });

  it('does not advertise recovery when the source runtime adapter is not registered', async () => {
    const engine = failedEngine();
    const planRef = { planId: 'plan-1' };
    const planStore = storedPlan(vi.fn().mockResolvedValue(planRef));
    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      { isSnapshotStale: vi.fn().mockResolvedValue(false) } as never,
      undefined,
      planStore as never,
      undefined,
      undefined,
      { fetchAndValidate: vi.fn().mockResolvedValue({}) } as never,
      { isSupported: vi.fn().mockReturnValue(false), listSupported: vi.fn() } as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      status: 'FAILED',
      controls: {
        recover: { available: false, reason: 'source_adapter_unavailable' },
      },
    });
  });

  it('does not advertise recovery when the current adapter lacks a required plan capability', async () => {
    const engine = failedEngine();
    const planRef = { planId: 'plan-1' };
    const planStore = storedPlan(vi.fn().mockResolvedValue(planRef));
    const planExecutabilityValidator = {
      validatePlan: vi.fn().mockResolvedValue({
        status: 'ERROR',
        code: 'MISSING_CAPABILITY',
        reason: 'Missing adapter capability: executor.dbt',
      }),
    };
    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      { isSnapshotStale: vi.fn().mockResolvedValue(false) } as never,
      undefined,
      planStore as never,
      undefined,
      undefined,
      { fetchAndValidate: vi.fn().mockResolvedValue({}) } as never,
      registeredTargetAdapterRegistry as never,
      undefined,
      undefined,
      planExecutabilityValidator as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      status: 'FAILED',
      controls: {
        recover: { available: false, reason: 'source_adapter_unavailable' },
      },
    });
    expect(planExecutabilityValidator.validatePlan).toHaveBeenCalledWith({
      tenantId: 'tenant-a',
      projectId: 'proj-1',
      environmentId: 'env-1',
      planRef,
      adapterId: 'temporal',
    });
  });
});
