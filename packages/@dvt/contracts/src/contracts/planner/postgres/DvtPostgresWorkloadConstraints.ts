/**
 * Owned concern: constrain the admitted PostgreSQL workload projection and publication.
 * @baseline ADR-0064 and ADR-0066: Bounded PostgreSQL projection and stable-table publication.
 * @decision Admit only current dialect profiles; keep cardinality and durable output rules here.
 * @consequence Shared workload identity facts remain independent of database providers.
 * @version 1.0.0
 */
import { z } from 'zod';

import { StepArtifactRefSchema } from '../../../step-registry/StepArtifactRef.js';
import { ConnectionRefSchema } from '../../source-import/ConnectedSourceRef.v1.js';
import { PostgresIdentifierV1Schema } from '../CanvasAuthoringFieldPolicy.v1.js';
import {
  DvtOperationalWorkloadSha256Schema,
  DvtOperationalWorkloadGraphRefSchema,
} from '../DvtOperationalWorkload.shared.js';
import { DvtTransformResultTargetV1Schema } from '../DvtTransformResultTarget.v1.js';

export const DVT_POSTGRES_OPERATIONAL_WORKLOAD_REQUIRED_CAPABILITY =
  'executor.dvt-postgres-operational-workload' as const;
export const DVT_POSTGRES_PROJECT_REL_PROFILE_ID = 'dvt.vtx2.postgres.project-rel.v1' as const;
export const DVT_POSTGRES_JOIN_PROFILE_ID = 'dvt.vtx2.postgres.join.v1' as const;
export const DVT_POSTGRES_SET_PROFILE_ID = 'dvt.vtx2.postgres.set.v1' as const;
export const DVT_POSTGRES_PROJECT_REL_TOOL_IDENTITY = 'pgsql-deparser@16.1.1' as const;

export const DvtOperationalTargetProjectionRefSchema = z
  .object({
    profileId: z.enum([
      DVT_POSTGRES_PROJECT_REL_PROFILE_ID,
      DVT_POSTGRES_JOIN_PROFILE_ID,
      DVT_POSTGRES_SET_PROFILE_ID,
    ]),
    toolIdentity: z.literal(DVT_POSTGRES_PROJECT_REL_TOOL_IDENTITY),
    semanticPlanSha256: DvtOperationalWorkloadSha256Schema,
    artifact: StepArtifactRefSchema.extend({ artifactKind: z.literal('compiled-sql') }).strict(),
  })
  .strict();

export const DvtOperationalRunTargetProjectionRefSchema =
  DvtOperationalTargetProjectionRefSchema.extend({
    schemaDigestSha256: DvtOperationalWorkloadSha256Schema,
    sourceSchemas: z.array(
      z
        .object({
          schema: PostgresIdentifierV1Schema,
          table: PostgresIdentifierV1Schema,
          columns: z.array(
            z
              .object({
                name: PostgresIdentifierV1Schema,
                postgresType: z.string().min(1),
              })
              .strict()
          ),
        })
        .strict()
    ),
  }).strict();
export const DvtOperationalPostgresConnectionRefSchema = ConnectionRefSchema.extend({
  provider: z.literal('postgres'),
}).strict();

const DvtOperationalTableOutputSchema = z
  .object({
    kind: z.literal('transform-result'),
    nodeId: z.string().min(1),
    disposition: z.literal('table'),
    target: DvtTransformResultTargetV1Schema,
    publicationPolicy: z.literal('postgres-stable-table-publication.v1'),
  })
  .strict();

export const DvtOperationalRunOutputSchema = z.discriminatedUnion('disposition', [
  DvtOperationalTableOutputSchema,
  z
    .object({
      kind: z.literal('transform-result'),
      nodeId: z.string().min(1),
      disposition: z.literal('ephemeral'),
    })
    .strict(),
]);

export function addDvtPostgresWorkloadProfileIssues(
  workload: {
    readonly graph: z.infer<typeof DvtOperationalWorkloadGraphRefSchema>;
    readonly targetProjection: { readonly profileId: string };
    readonly publicationBoundaries?: readonly unknown[];
  },
  context: z.RefinementCtx
): void {
  const publicationCount = workload.publicationBoundaries?.length ?? 0;
  const nodeCount = workload.graph.selectedNodeIds.length - publicationCount;
  const edgeCount = workload.graph.selectedEdgeIds.length - publicationCount;
  // JOIN operands may be distinct occurrences of one physical source.
  const minimumNodes = workload.targetProjection.profileId === DVT_POSTGRES_JOIN_PROFILE_ID ? 2 : 3;
  const cardinalityMatches =
    workload.targetProjection.profileId === DVT_POSTGRES_PROJECT_REL_PROFILE_ID
      ? nodeCount === 2 && edgeCount === 1
      : nodeCount >= minimumNodes && edgeCount === nodeCount - 1;
  if (!cardinalityMatches) {
    context.addIssue({
      code: 'custom',
      path: ['graph'],
      message: 'Selected graph cardinality must match the bounded target projection profile.',
    });
  }
}
