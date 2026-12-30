import {
  DVT_POSTGRES_PROJECT_REL_PROFILE_ID,
  DVT_POSTGRES_PROJECT_REL_TOOL_IDENTITY,
  DVT_SUBSTRAIT_PROFILE_REF_V1,
  KNOWN_STEP_KINDS,
  createDvtPostgresOutputSchemaDigestV1,
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  parseExecutionPlan,
  parseExecutionSelection,
  parsePlanRef,
  parseRunExecutionContextRef,
  type DvtOperationalRunWorkloadV1,
  type StartRunCommand,
} from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';

import { WarehouseConnectionNotFoundError } from '../../../src/application/ports/warehouseSourceImport.js';
import { DvtPostgresRunExecutionContextPreparer } from '../../../src/application/services/postgres/DvtPostgresRunExecutionContextPreparer.js';
import { RunExecutionContextBindingUseCase } from '../../../src/application/services/RunExecutionContextBindingUseCase.js';
import { EnvironmentId, ProjectId, TenantId } from '../../../src/domain/auth/types.js';
import { mapStartRunResult } from '../../../src/entrypoints/http/httpErrorMapper.js';
import { buildWorkspaceGraphDraft } from '../../fixtures/workspaceGraphDraftFixture.js';

import { buildAuthorizedContext } from './engineStartRunUseCase.test.support.js';

type Dependencies = ConstructorParameters<typeof RunExecutionContextBindingUseCase>[0];
type PostgresDependencies = ConstructorParameters<typeof DvtPostgresRunExecutionContextPreparer>[0];

const PLAN_ID = 'd'.repeat(64);
const PLAN_REF = parsePlanRef({
  uri: 'dvt-plan://postgres/dvt-run-plan',
  sha256: 'a'.repeat(64),
  schemaVersion: '1.0',
  planId: PLAN_ID,
  planVersion: '1.0',
});
const RUN_CONTEXT_REF = parseRunExecutionContextRef({
  uri: 'file:///run-contexts/dvt-run.json',
  sha256: 'c'.repeat(64),
  schemaVersion: 'v1.0',
  planId: PLAN_ID,
  planVersion: '1.0',
});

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
            publicationToken: expect.stringMatching(/^[0-9a-f]{64}$/u),
            expectedPredecessorToken: 'absent',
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

  it.each([0, 2])(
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

function dependencies(input: {
  readonly delegate: Dependencies['delegate'];
  readonly contextWriter: Dependencies['contextWriter'];
  readonly getConnection: PostgresDependencies['catalog']['getConnection'];
  readonly observe?: NonNullable<PostgresDependencies['predecessorReader']>['observe'];
}): Dependencies {
  const unexpected = vi.fn(async (): Promise<never> => {
    throw new Error('Unexpected dependency call');
  });
  return {
    delegate: input.delegate,
    contextWriter: input.contextWriter,
    preparers: [
      new DvtPostgresRunExecutionContextPreparer({
        workspaceGraphDraftStore: {
          read: async (scope) => ({
            scope,
            revision: 'revision-a',
            schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
            draftPayload: buildWorkspaceGraphDraft({
              canvas: { id: 'canvas-a', kind: 'transformation', title: 'Sales' },
            }),
            updatedAt: '2026-12-15T00:00:00Z',
          }),
        },
        catalog: {
          listConnections: unexpected,
          listSourceObjects: unexpected,
          getConnection: input.getConnection,
          createConnection: unexpected,
          renameConnection: unexpected,
        },
        ...(input.observe === undefined ? {} : { predecessorReader: { observe: input.observe } }),
      }),
    ],
  };
}

function makeDelegate(): Dependencies['delegate'] {
  return {
    execute: vi.fn(async () => ({
      ok: true as const,
      value: { kind: 'accepted' as const, runId: 'run-dvt-1', accepted: true as const },
    })),
  };
}

function admission(
  stepTypeConfig: unknown
): Parameters<RunExecutionContextBindingUseCase['executeAdmitted']>[2] {
  const plan = parseExecutionPlan({
    metadata: {
      planId: PLAN_ID,
      planVersion: '1.0',
      schemaVersion: '1.0',
      contractVersion: '1.0.0',
      inputHashSha256: 'e'.repeat(64),
      createdAtIso: '2026-09-15T00:00:00.000Z',
      ownership: { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'env-a' },
    },
    steps: [
      {
        stepId: 'transform-a',
        kind: KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD,
        dependsOn: [],
        stepTypeConfig,
      },
    ],
  });
  return {
    accepted: true,
    planRef: PLAN_REF,
    scopedPlanRef: {
      tenantId: 'tenant-a',
      projectId: 'project-a',
      environmentId: 'env-a',
      planRef: PLAN_REF,
    },
    materialized: { executionPolicy: {}, plan },
    planRecord: {
      tenantId: 'tenant-a',
      projectId: 'project-a',
      environmentId: 'env-a',
      planId: PLAN_ID,
      canonicalPlanJson: JSON.stringify(plan),
      canonicalHash: 'f'.repeat(64),
      planVersion: '1.0',
      schemaVersion: '1.0',
      contractVersion: '1.0.0',
      sourceRef: PLAN_REF.uri,
      createdAtIso: '2026-09-15T00:00:00.000Z',
      updatedAtIso: '2026-09-15T00:00:00.000Z',
      state: 'ACTIVE',
    },
    validation: { status: 'OK', planId: PLAN_ID, adapterId: 'temporal' },
    validationRecord: {
      planId: PLAN_ID,
      state: 'VALID',
      storedAtIso: '2026-09-15T00:00:00.000Z',
      updatedAtIso: '2026-09-15T00:00:00.000Z',
    },
  };
}

function runTargetProjection(): DvtOperationalRunWorkloadV1['targetProjection'] {
  const semanticPlanSha256 = '1'.repeat(64);
  return {
    profileId: DVT_POSTGRES_PROJECT_REL_PROFILE_ID,
    toolIdentity: DVT_POSTGRES_PROJECT_REL_TOOL_IDENTITY,
    semanticPlanSha256,
    schemaDigestSha256: createDvtPostgresOutputSchemaDigestV1({
      schemaVersion: 'dvt-postgres-output-schema.v1',
      columns: [
        {
          ordinal: 0,
          name: 'order_id',
          postgresType: 'bigint',
          nullable: true,
          defaultExpression: null,
          generatedExpression: null,
          collation: null,
        },
      ],
      constraints: [],
      indexes: [],
    }),
    sourceSchemas: [],
    artifact: {
      artifactKind: 'compiled-sql',
      sha256: '2'.repeat(64),
      storageUri: `s3://dvt-artifacts/tenants/tenant-a/${'2'.repeat(64)}`,
      sizeBytes: 64,
      encoding: 'utf-8',
    },
  };
}

function buildRunWorkload(): DvtOperationalRunWorkloadV1 {
  const targetProjection = runTargetProjection();
  return {
    schemaVersion: 'dvt-operational-workload.v1',
    executionIntent: 'run',
    scope: { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'env-a' },
    graph: {
      draftRevision: 'revision-a',
      canvasId: 'canvas-a',
      selectedNodeIds: ['source-a', 'transform-a'],
      selectedEdgeIds: ['source-transform'],
    },
    semantics: [
      {
        transformNodeId: 'transform-a',
        semanticPlanSha256: targetProjection.semanticPlanSha256,
        profile: DVT_SUBSTRAIT_PROFILE_REF_V1,
      },
    ],
    targetProjection,
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: 'warehouse-a',
      provider: 'postgres',
    },
    output: {
      kind: 'transform-result',
      nodeId: 'transform-a',
      disposition: 'table',
      target: {
        schemaVersion: 'dvt-transform-result-target.v1',
        connectionRef: {
          schemaVersion: 'connection-ref.v1',
          connectionId: 'warehouse-a',
          provider: 'postgres',
        },
        schema: 'analytics',
        relation: 'orders_result',
      },
      publicationPolicy: 'postgres-stable-table-publication.v1',
    },
    publicationBoundaries: [],
  };
}

function buildPreviewWorkload(): unknown {
  const run = buildRunWorkload();
  const {
    schemaDigestSha256: _schemaDigestSha256,
    sourceSchemas: _sourceSchemas,
    ...targetProjection
  } = run.targetProjection;
  return {
    schemaVersion: 'dvt-operational-workload.v1',
    executionIntent: 'preview',
    scope: run.scope,
    graph: run.graph,
    semantics: run.semantics,
    targetProjection,
    connectionRef: run.connectionRef,
    output: { kind: 'ephemeral-preview', nodeId: 'transform-a' },
  };
}

function command(): StartRunCommand {
  return {
    runId: 'run-dvt-1',
    targetAdapter: 'temporal',
    planRef: PLAN_REF,
    selection: parseExecutionSelection({ mode: 'explicit', nodeIds: ['transform-a'] }),
  };
}

function authorizedContext(): ReturnType<typeof buildAuthorizedContext> {
  return {
    ...buildAuthorizedContext('tenant-a'),
    scope: {
      resource: 'environment',
      tenantId: TenantId.unsafe('tenant-a'),
      projectId: ProjectId.unsafe('project-a'),
      environmentId: EnvironmentId.unsafe('env-a'),
    },
    authorizedAt: new Date('2026-09-15T00:00:00.000Z'),
  };
}
