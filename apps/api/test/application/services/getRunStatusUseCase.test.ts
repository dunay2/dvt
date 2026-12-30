/** Exercise staleness telemetry, enrichment and immediate cancellation. */
import { describe, expect, it, vi } from 'vitest';

import { GetRunStatusUseCase } from '../../../src/application/services/getRunStatusUseCase.js';

import {
  registeredTargetAdapterRegistry,
  queryContext,
  expectedOperationalIdentity,
  createStateStore,
} from './getRunStatus.test-support.js';

function telemetryRecorder(): NonNullable<ConstructorParameters<typeof GetRunStatusUseCase>[4]> {
  return { recordSnapshotStalenessResult: vi.fn(), recordSnapshotStalenessFallback: vi.fn() };
}

const runningDiagnostics = {
  runId: 'provider-run-1',
  planId: 'plan-1',
  adapter: 'temporal',
  status: 'RUNNING',
  pointers: [
    {
      kind: 'trace',
      label: 'Trace query',
      value: 'trace runId=provider-run-1 planId=plan-1 adapter=temporal status=RUNNING',
    },
    {
      kind: 'log',
      label: 'Log query',
      value: 'logs runId=provider-run-1 planId=plan-1 adapter=temporal status=RUNNING',
    },
  ],
};

describe('GetRunStatusUseCase', () => {
  it('advertises cancellation when a pending run has confirmed provider dispatch', async () => {
    const engine = {
      getRunStatus: vi.fn().mockResolvedValue({
        runId: 'provider-run-1',
        status: 'PENDING',
      }),
    };
    const startDispatchResolver = {
      resolve: vi.fn().mockResolvedValue({
        kind: 'confirmed',
        runRef: {
          provider: 'temporal',
          tenantId: 'tenant-a',
          namespace: 'default',
          workflowId: 'wf-1',
          runId: 'provider-run-1',
        },
      }),
    };
    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      registeredTargetAdapterRegistry as never,
      startDispatchResolver
    );

    const result = await useCase.execute(
      { runId: 'run-1', enriched: false },
      queryContext as never
    );

    expect(result.controls.cancel).toEqual({ available: true });
    expect(startDispatchResolver.resolve).toHaveBeenCalledOnce();
  });

  it('projects an accepted cancellation receipt before runtime lifecycle catches up', async () => {
    const engine = {
      getRunStatus: vi.fn().mockResolvedValue({
        runId: 'provider-run-1',
        status: 'RUNNING',
      }),
    };
    const cancellationReceipts = {
      hasAccepted: vi.fn().mockResolvedValue(true),
      recordAccepted: vi.fn(),
    };
    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      registeredTargetAdapterRegistry as never,
      undefined,
      cancellationReceipts
    );

    const result = await useCase.execute(
      { runId: 'run-1', enriched: false },
      queryContext as never
    );

    expect(result.controls.cancel).toEqual({
      available: false,
      reason: 'cancellation_pending',
    });
    expect(cancellationReceipts.hasAccepted).toHaveBeenCalledWith({
      tenantId: 'tenant-a',
      runId: 'run-1',
      logicalAttemptId: 1,
      planId: 'plan-1',
      planVersion: '1.0',
    });
  });

  it('loads metadata and returns projected engine status with FRESH staleness', async () => {
    const engine = {
      async getRunStatus(runRef: unknown) {
        expect(runRef).toEqual({
          provider: 'temporal',
          tenantId: 'tenant-a',
          namespace: 'default',
          workflowId: 'wf-1',
          runId: 'provider-run-1',
        });
        return {
          runId: 'provider-run-1',
          status: 'RUNNING' as const,
        };
      },
      async getRunEnrichment() {
        throw new Error('should not be called');
      },
    };

    const stalenessReader = {
      isSnapshotStale: vi.fn().mockResolvedValue(false),
    };

    const telemetry = telemetryRecorder();

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      stalenessReader as never,
      telemetry as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toEqual({
      ...expectedOperationalIdentity,
      status: 'RUNNING',
      controls: {
        cancel: { available: true },
        recover: { available: false, reason: 'run_active' },
      },
      enriched: false,
      snapshotStaleness: 'FRESH',
      diagnostics: runningDiagnostics,
    });
    expect(stalenessReader.isSnapshotStale).toHaveBeenCalledWith('tenant-a', 'run-1');
    expect(telemetry.recordSnapshotStalenessResult).toHaveBeenCalledWith(
      'FRESH',
      'tenant-a',
      'run-1'
    );
    expect(telemetry.recordSnapshotStalenessFallback).not.toHaveBeenCalled();
  });

  it('returns STALE staleness when staleness query reports stale snapshot', async () => {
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

    const telemetry = telemetryRecorder();

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(true),
      } as never,
      telemetry as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
    ).resolves.toMatchObject({
      snapshotStaleness: 'STALE',
    });
    expect(telemetry.recordSnapshotStalenessResult).toHaveBeenCalledWith(
      'STALE',
      'tenant-a',
      'run-1'
    );
    expect(telemetry.recordSnapshotStalenessFallback).not.toHaveBeenCalled();
  });

  it.each([
    ['missing', undefined, 'query_not_wired'],
    [
      'failed',
      { isSnapshotStale: vi.fn().mockRejectedValue(new Error('staleness query failed')) },
      'query_failed',
    ],
    ['unknown', { isSnapshotStale: vi.fn().mockResolvedValue(null) }, 'query_failed'],
  ] as const)(
    'reports UNKNOWN and fallback telemetry when the reader is %s',
    async (_case, reader, reason) => {
      const engine = {
        getRunStatus: vi.fn().mockResolvedValue({ runId: 'provider-run-1', status: 'RUNNING' }),
      };
      const telemetry = telemetryRecorder();
      const useCase = new GetRunStatusUseCase(
        engine as never,
        engine as never,
        createStateStore() as never,
        reader,
        telemetry
      );
      await expect(
        useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
      ).resolves.toMatchObject({ snapshotStaleness: 'UNKNOWN' });
      expect(telemetry.recordSnapshotStalenessFallback).toHaveBeenCalledWith(
        reason,
        'tenant-a',
        'run-1'
      );
      expect(telemetry.recordSnapshotStalenessResult).toHaveBeenCalledWith(
        'UNKNOWN',
        'tenant-a',
        'run-1'
      );
    }
  );
  it.each([undefined, { isSnapshotStale: vi.fn().mockResolvedValue(false) }])(
    'does not emit telemetry on status failure with reader %o',
    async (reader) => {
      const telemetry = telemetryRecorder();
      const engine = { getRunStatus: vi.fn().mockRejectedValue(new Error('engine unavailable')) };
      const useCase = new GetRunStatusUseCase(
        engine as never,
        engine as never,
        createStateStore() as never,
        reader,
        telemetry
      );
      await expect(
        useCase.execute({ runId: 'run-1', enriched: false }, queryContext as never)
      ).rejects.toThrow(/engine unavailable/);
      expect(telemetry.recordSnapshotStalenessFallback).not.toHaveBeenCalled();
      expect(telemetry.recordSnapshotStalenessResult).not.toHaveBeenCalled();
    }
  );
  it('uses the enriched path when requested', async () => {
    const engine = {
      async getRunStatus() {
        throw new Error('should not be called');
      },
      async getRunEnrichment() {
        return {
          canonical: {
            runId: 'provider-run-1',
            status: 'RUNNING' as const,
          },
          providerView: {
            provider: 'temporal' as const,
            providerStatus: 'RUNNING',
            providerSubstatus: 'temporal/QUEUED',
          },
        };
      },
    };

    const telemetry = telemetryRecorder();

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never,
      telemetry as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: true }, queryContext as never)
    ).resolves.toEqual({
      ...expectedOperationalIdentity,
      status: 'RUNNING',
      controls: {
        cancel: { available: true },
        recover: { available: false, reason: 'run_active' },
      },
      enriched: true,
      snapshotStaleness: 'FRESH',
      diagnostics: runningDiagnostics,
      providerView: {
        provider: 'temporal',
        providerStatus: 'RUNNING',
        providerSubstatus: 'temporal/QUEUED',
      },
    });
    expect(telemetry.recordSnapshotStalenessResult).toHaveBeenCalledWith(
      'FRESH',
      'tenant-a',
      'run-1'
    );
    expect(telemetry.recordSnapshotStalenessFallback).not.toHaveBeenCalled();
  });

  it('rejects enriched status when enrichment times out instead of returning partial status', async () => {
    const engine = {
      async getRunStatus() {
        throw new Error('should not be called');
      },
      async getRunEnrichment() {
        throw new Error('adapter.getProviderStatusView timed out after 5ms');
      },
    };

    const telemetry = telemetryRecorder();

    const useCase = new GetRunStatusUseCase(
      engine as never,
      engine as never,
      createStateStore() as never,
      {
        isSnapshotStale: vi.fn().mockResolvedValue(false),
      } as never,
      telemetry as never
    );

    await expect(
      useCase.execute({ runId: 'run-1', enriched: true }, queryContext as never)
    ).rejects.toThrow(/adapter\.getProviderStatusView timed out after 5ms/);

    expect(telemetry.recordSnapshotStalenessFallback).not.toHaveBeenCalled();
    expect(telemetry.recordSnapshotStalenessResult).not.toHaveBeenCalled();
  });
});
