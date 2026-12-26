import { createHash } from 'node:crypto';

import {
  CURRENT_EXECUTION_PLAN_CONTRACT_VERSION,
  CURRENT_EXECUTION_PLAN_SCHEMA_VERSION,
  CURRENT_EXECUTION_PLAN_VERSION,
  DVT_POSTGRES_PROJECT_REL_PROFILE_ID,
  DVT_POSTGRES_PROJECT_REL_TOOL_IDENTITY,
  DVT_SUBSTRAIT_PROFILE_REF_V1,
  KNOWN_STEP_KINDS,
  createDvtPostgresOutputSchemaDigestV1,
  parseExecutionPlan,
  type DvtOperationalRunWorkloadV1,
  DvtOperationalRunWorkloadV1Schema,
  type DvtPostgresOutputSchemaV1,
  type ExecutionPlan,
} from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

type Sources = DvtOperationalRunWorkloadV1['targetProjection']['sourceSchemas'];
export type Publication = Readonly<{
  stepId: string;
  relation: string;
  sql: string;
  sourceSchemas: Sources;
  dependsOn: string[];
  requiredPublications?: string[];
  expectedPredecessorToken: string;
}>;
export type SqlArtifact = { storageUri: string; sha256: string; sizeBytes: number };
type Projected = Publication & { artifact: SqlArtifact };

export interface DvtPostgresPlanFixtureInput {
  readonly tenantId: string;
  readonly projectId: string;
  readonly environmentId: string;
  readonly publications: readonly Projected[];
  readonly maxInFlight: number;
}

export function createDvtPostgresExecutionPlan(input: DvtPostgresPlanFixtureInput): ExecutionPlan {
  const steps = input.publications.map((publication) => postgresStep(input, publication));
  const inputHashSha256 = digest(jcsCanonicalize({ steps, maxInFlight: input.maxInFlight }));
  const planId = digest(
    jcsCanonicalize({
      metadata: { planVersion: CURRENT_EXECUTION_PLAN_VERSION, inputHashSha256 },
      steps,
    })
  );

  return parseExecutionPlan({
    metadata: {
      planId,
      planVersion: CURRENT_EXECUTION_PLAN_VERSION,
      schemaVersion: CURRENT_EXECUTION_PLAN_SCHEMA_VERSION,
      contractVersion: CURRENT_EXECUTION_PLAN_CONTRACT_VERSION,
      inputHashSha256,
      createdAtIso: '2026-09-15T12:00:00.000Z',
      ownership: {
        tenantId: input.tenantId,
        projectId: input.projectId,
        environmentId: input.environmentId,
      },
    },
    steps,
  });
}

function postgresStep(
  input: DvtPostgresPlanFixtureInput,
  { relation, stepId, dependsOn, sourceSchemas, artifact, requiredPublications }: Projected
): ExecutionPlan['steps'][number] {
  const semanticPlanSha256 = digest('semantic:select-order');
  const schemaDigestSha256 = createDvtPostgresOutputSchemaDigestV1({
    schemaVersion: 'dvt-postgres-output-schema.v1',
    columns: [column(0, 'order_id', 'bigint'), column(1, 'status', 'text')],
    constraints: [],
    indexes: [],
  });
  return {
    stepId,
    kind: KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD,
    dependsOn,
    stepTypeConfig: DvtOperationalRunWorkloadV1Schema.parse({
      schemaVersion: 'dvt-operational-workload.v1',
      executionIntent: 'run',
      ...(requiredPublications ? { requiredPublications } : {}),
      concurrency: { maxInFlight: input.maxInFlight },
      scope: {
        tenantId: input.tenantId,
        projectId: input.projectId,
        environmentId: input.environmentId,
      },
      graph: {
        draftRevision: 'revision-service-1',
        canvasId: 'canvas-service',
        selectedNodeIds: ['source-orders', stepId],
        selectedEdgeIds: ['source-' + stepId],
      },
      semantics: [
        {
          transformNodeId: stepId,
          semanticPlanSha256,
          profile: DVT_SUBSTRAIT_PROFILE_REF_V1,
        },
      ],
      targetProjection: {
        profileId: DVT_POSTGRES_PROJECT_REL_PROFILE_ID,
        toolIdentity: DVT_POSTGRES_PROJECT_REL_TOOL_IDENTITY,
        semanticPlanSha256,
        schemaDigestSha256,
        sourceSchemas,
        artifact: {
          artifactKind: 'compiled-sql',
          ...artifact,
          encoding: 'utf-8',
        },
      },
      connectionRef: connectionRef(),
      output: {
        kind: 'transform-result',
        nodeId: stepId,
        disposition: 'table',
        target: {
          schemaVersion: 'dvt-transform-result-target.v1',
          connectionRef: connectionRef(),
          schema: 'public',
          relation,
        },
        publicationPolicy: 'postgres-stable-table-publication.v1',
      },
      publicationBoundaries: [],
    }),
  };
}

export function digest(value: Uint8Array | string): string {
  return createHash('sha256').update(value).digest('hex');
}

function connectionRef(): DvtOperationalRunWorkloadV1['connectionRef'] {
  return {
    schemaVersion: 'connection-ref.v1' as const,
    connectionId: 'warehouse-a',
    provider: 'postgres' as const,
  };
}

function column(
  ordinal: number,
  name: string,
  postgresType: 'bigint' | 'text'
): DvtPostgresOutputSchemaV1['columns'][number] {
  return {
    ordinal,
    name,
    postgresType,
    nullable: true,
    defaultExpression: null,
    generatedExpression: null,
    collation: null,
  };
}
