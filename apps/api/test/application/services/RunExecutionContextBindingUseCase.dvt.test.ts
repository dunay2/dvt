import { parseExecutionSelection } from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';

import { WarehouseConnectionNotFoundError } from '../../../src/application/ports/warehouseSourceImport.js';
import { RunExecutionContextBindingUseCase } from '../../../src/application/services/RunExecutionContextBindingUseCase.js';
import { mapStartRunResult } from '../../../src/entrypoints/http/httpErrorMapper.js';

import {
  PLAN_REF,
  RUN_CONTEXT_REF,
  admission,
  authorizedContext,
  buildPreviewWorkload,
  buildRunWorkload,
  command,
  dependencies,
  makeDelegate,
} from './dvtRunContext.test-support.js';

describe('RunExecutionContextBindingUseCase DVT runtime binding', () => {
  it('rejects a changed output before writing context or dispatching', async () => {
    const delegate = makeDelegate();
    const contextWriter = { write: vi.fn() };
    const getConnection = vi.fn();
    const useCase = new RunExecutionContextBindingUseCase(
      dependencies({ delegate, contextWriter, getConnection })
    );
    const selection = parseExecutionSelection({ mode: 'explicit', nodeIds: ['other-model'] });
    const result = await useCase.executeAdmitted(
      { ...command(), selection },
      authorizedContext(),
      admission(buildRunWorkload())
    );
    expect(result).toMatchObject({
      ok: true,
      value: { accepted: false, cause: 'dvt_projection_stale' },
    });
    expect(getConnection).not.toHaveBeenCalled();
    expect(contextWriter.write).not.toHaveBeenCalled();
    expect(delegate.execute).not.toHaveBeenCalled();
  });

  it('persists the governed PostgreSQL connection context before dispatch', async () => {
    const delegate = makeDelegate();
    const contextWriter = {
      write: vi.fn(async () => ({ ok: true as const, ref: RUN_CONTEXT_REF })),
    };
    const getConnection = vi.fn(async () => ({
      id: 'warehouse-a',
      name: 'Warehouse A',
      type: 'postgres' as const,
      database: 'analytics',
      credentialRef: 'postgres:warehouse-a',
      sourceObjects: [],
    }));
    const observe = vi.fn(async () => ({
      ok: true as const,
      predecessorToken: null,
    }));
    const useCase = new RunExecutionContextBindingUseCase(
      dependencies({ delegate, contextWriter, getConnection, observe })
    );

    const result = await useCase.executeAdmitted(
      command(),
      authorizedContext(),
      admission(buildRunWorkload())
    );

    expect(result).toMatchObject({ ok: true, value: { kind: 'accepted' } });
    expect(getConnection).toHaveBeenCalledWith(
      { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'env-a' },
      'warehouse-a'
    );
    expect(contextWriter.write).toHaveBeenCalledWith({
      runId: 'run-dvt-1',
      context: expect.objectContaining({
        pluginContexts: {
          'dvt-postgres': {
            connectionRef: buildRunWorkload().connectionRef,
            credentialRef: 'postgres:warehouse-a',
            schemaVersion: 'dvt-postgres-run.v1',
            publications: [
              expect.objectContaining({
                stepId: 'transform-a',
                publicationToken: expect.stringMatching(/^[0-9a-f]{64}$/u),
                expectedPredecessorToken: 'absent',
              }),
            ],
          },
        },
      }),
    });
    expect(delegate.execute).toHaveBeenCalledWith(
      expect.objectContaining({ planRef: PLAN_REF, runExecutionContextRef: RUN_CONTEXT_REF }),
      expect.any(Object)
    );
  });

  it.each([
    ['Preview intent', buildPreviewWorkload],
    ['retired V2', () => ({ ...buildRunWorkload(), schemaVersion: 'dvt-operational-workload.v2' })],
    ['missing intent', () => ({ ...buildRunWorkload(), executionIntent: undefined })],
    [
      'retired INNER profile',
      () => {
        const workload = buildRunWorkload();
        return {
          ...workload,
          targetProjection: {
            ...workload.targetProjection,
            profileId: 'dvt.vtx2.postgres.inner-join.v1',
          },
        };
      },
    ],
  ] as const)('rejects %s before dispatch', async (_label, workload) => {
    const delegate = makeDelegate();
    const contextWriter = { write: vi.fn() };
    const getConnection = vi.fn();
    const observe = vi.fn();
    const useCase = new RunExecutionContextBindingUseCase(
      dependencies({ delegate, contextWriter, getConnection, observe })
    );

    const result = await useCase.executeAdmitted(
      command(),
      authorizedContext(),
      admission(workload())
    );

    expect(result).toMatchObject({
      value: {
        kind: 'plan_rejected',
        code: 'REJECTED',
        cause: 'dvt_run_intent_required',
      },
    });
    expect(getConnection).not.toHaveBeenCalled();
    expect(observe).not.toHaveBeenCalled();
    expect(contextWriter.write).not.toHaveBeenCalled();
    expect(delegate.execute).not.toHaveBeenCalled();
    if (!result.ok) throw new Error('Expected a rejected StartRun result');
    expect(mapStartRunResult(result.value)).toMatchObject({
      status: 422,
      body: { error: { reason: 'plan_rejected', details: { cause: 'dvt_run_intent_required' } } },
    });
  });

  it.each([0, 4])(
    'handles %i DVT workloads without reading a provider or writing context',
    async (count) => {
      const delegate = makeDelegate();
      const contextWriter = { write: vi.fn() };
      const getConnection = vi.fn();
      const useCase = new RunExecutionContextBindingUseCase(
        dependencies({ delegate, contextWriter, getConnection })
      );
      const admitted = admission(buildRunWorkload());
      const plan = admitted.materialized.plan;
      const steps = Array.from({ length: count }, (_, index) => ({
        ...plan.steps[0]!,
        stepId: `transform-${index}`,
      }));
      const result = await useCase.executeAdmitted(command(), authorizedContext(), {
        ...admitted,
        materialized: { ...admitted.materialized, plan: { ...plan, steps } },
      });
      expect(result).toMatchObject({
        value:
          count === 0
            ? { kind: 'accepted' }
            : { kind: 'plan_rejected', cause: 'dvt_run_workload_count_invalid' },
      });
      expect(getConnection).not.toHaveBeenCalled();
      expect(contextWriter.write).not.toHaveBeenCalled();
      expect(delegate.execute).toHaveBeenCalledTimes(count === 0 ? 1 : 0);
    }
  );

  it.each([
    ['foreign identity', 'warehouse-other', 'postgres:warehouse-a'],
    ['missing credentials', 'warehouse-a', null],
  ] as const)('rejects %s without observing publication', async (_label, id, credentialRef) => {
    const delegate = makeDelegate();
    const contextWriter = { write: vi.fn() };
    const observe = vi.fn();
    const useCase = new RunExecutionContextBindingUseCase(
      dependencies({
        delegate,
        contextWriter,
        observe,
        getConnection: vi.fn(async () => ({
          id,
          name: 'Warehouse A',
          type: 'postgres' as const,
          database: 'analytics',
          sourceObjects: [],
          ...(credentialRef === null ? {} : { credentialRef }),
        })),
      })
    );
    const result = await useCase.executeAdmitted(
      command(),
      authorizedContext(),
      admission(buildRunWorkload())
    );
    expect(result).toMatchObject({ value: { cause: 'dvt_run_connection_unavailable' } });
    expect(observe).not.toHaveBeenCalled();
    expect(contextWriter.write).not.toHaveBeenCalled();
    expect(delegate.execute).not.toHaveBeenCalled();
  });

  it('rejects absent publication admission without writes or dispatch', async () => {
    const delegate = makeDelegate();
    const contextWriter = { write: vi.fn() };
    const deps = dependencies({
      delegate,
      contextWriter,
      getConnection: vi.fn(async () => ({
        id: 'warehouse-a',
        name: 'Warehouse A',
        type: 'postgres' as const,
        database: 'analytics',
        credentialRef: 'postgres:warehouse-a',
        sourceObjects: [],
      })),
    });
    const result = await new RunExecutionContextBindingUseCase(deps).executeAdmitted(
      command(),
      authorizedContext(),
      admission(buildRunWorkload())
    );
    expect(result).toMatchObject({ value: { cause: 'dvt_run_publication_unavailable' } });
    expect(contextWriter.write).not.toHaveBeenCalled();
    expect(delegate.execute).not.toHaveBeenCalled();
  });

  it.each([
    ['credential_unavailable', 'dvt_run_connection_unavailable'],
    ['unmanaged_target', 'dvt_run_target_unmanaged'],
    ['schema_mismatch', 'dvt_run_schema_mismatch'],
  ] as const)('preserves %s as a typed rejection without dispatch', async (reason, cause) => {
    const delegate = makeDelegate();
    const contextWriter = { write: vi.fn() };
    const useCase = new RunExecutionContextBindingUseCase(
      dependencies({
        delegate,
        contextWriter,
        getConnection: vi.fn(async () => ({
          id: 'warehouse-a',
          name: 'Warehouse A',
          type: 'postgres' as const,
          database: 'analytics',
          credentialRef: 'postgres:warehouse-a',
          sourceObjects: [],
        })),
        observe: vi.fn(async () => ({ ok: false as const, reason })),
      })
    );
    const result = await useCase.executeAdmitted(
      command(),
      authorizedContext(),
      admission(buildRunWorkload())
    );
    expect(result).toMatchObject({ value: { kind: 'plan_rejected', code: 'REJECTED', cause } });
    expect(contextWriter.write).not.toHaveBeenCalled();
    expect(delegate.execute).not.toHaveBeenCalled();
  });

  it('rejects a connection outside the authorized workspace before provider effects', async () => {
    const delegate = makeDelegate();
    const contextWriter = { write: vi.fn() };
    const observe = vi.fn();
    const useCase = new RunExecutionContextBindingUseCase(
      dependencies({
        delegate,
        contextWriter,
        observe,
        getConnection: vi.fn(async () => {
          throw new WarehouseConnectionNotFoundError('warehouse-a');
        }),
      })
    );
    const result = await useCase.executeAdmitted(
      command(),
      authorizedContext(),
      admission(buildRunWorkload())
    );
    expect(result).toMatchObject({ value: { cause: 'dvt_run_connection_not_found' } });
    expect(observe).not.toHaveBeenCalled();
    expect(contextWriter.write).not.toHaveBeenCalled();
    expect(delegate.execute).not.toHaveBeenCalled();
  });
});
