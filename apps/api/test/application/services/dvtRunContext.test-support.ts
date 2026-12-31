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
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { vi } from 'vitest';

import { DvtPostgresRunExecutionContextPreparer } from '../../../src/application/services/postgres/DvtPostgresRunExecutionContextPreparer.js';
import type { RunExecutionContextBindingUseCase } from '../../../src/application/services/RunExecutionContextBindingUseCase.js';
import { EnvironmentId, ProjectId, TenantId } from '../../../src/domain/auth/types.js';
import { buildWorkspaceGraphDraft } from '../../fixtures/workspaceGraphDraftFixture.js';

import { buildAuthorizedContext } from './engineStartRunUseCase.test.support.js';

type Dependencies = ConstructorParameters<typeof RunExecutionContextBindingUseCase>[0];
type PostgresDependencies = ConstructorParameters<typeof DvtPostgresRunExecutionContextPreparer>[0];

const PLAN_ID = 'd'.repeat(64);
export const PLAN_REF = parsePlanRef({
  uri: 'dvt-plan://postgres/dvt-run-plan',
  sha256: 'a'.repeat(64),
  schemaVersion: '1.0',
  planId: PLAN_ID,
  planVersion: '1.0',
});
export const RUN_CONTEXT_REF = parseRunExecutionContextRef({
  uri: 'file:///run-contexts/dvt-run.json',
  sha256: 'c'.repeat(64),
  schemaVersion: 'v1.0',
  planId: PLAN_ID,
  planVersion: '1.0',
});

export function dependencies(input: {
  readonly delegate: Dependencies['delegate'];
  readonly contextWriter: Dependencies['contextWriter'];
  readonly getConnection: PostgresDependencies['catalog']['getConnection'];
  readonly draft?: WorkspaceGraphAuthoringDraft | undefined;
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
            draftPayload:
              input.draft ??
              buildWorkspaceGraphDraft({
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

export function makeDelegate(): Dependencies['delegate'] {
  return {
    execute: vi.fn(async () => ({
      ok: true as const,
      value: { kind: 'accepted' as const, runId: 'run-dvt-1', accepted: true as const },
    })),
  };
}

export function admission(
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

export function buildRunWorkload(): DvtOperationalRunWorkloadV1 {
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

export function publicationWorkload(
  id: string,
  relation = id,
  connectionId = 'warehouse-a'
): DvtOperationalRunWorkloadV1 {
  const base = buildRunWorkload();
  if (base.output.disposition !== 'table') throw new Error('Expected table');
  const connectionRef = { ...base.connectionRef, connectionId };
  return {
    ...base,
    connectionRef,
    graph: { ...base.graph, selectedNodeIds: ['source-a', id], selectedEdgeIds: ['source-' + id] },
    semantics: [{ ...base.semantics[0]!, transformNodeId: id }],
    output: {
      ...base.output,
      nodeId: id,
      target: { ...base.output.target, connectionRef, relation },
    },
  };
}

export function buildPreviewWorkload(): unknown {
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

export function command(): StartRunCommand {
  return {
    runId: 'run-dvt-1',
    targetAdapter: 'temporal',
    planRef: PLAN_REF,
    selection: parseExecutionSelection({ mode: 'explicit', nodeIds: ['transform-a'] }),
  };
}

export function authorizedContext(): ReturnType<typeof buildAuthorizedContext> {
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
