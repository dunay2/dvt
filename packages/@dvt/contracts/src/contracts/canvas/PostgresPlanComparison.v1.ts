/**
 * Owned concern: validate bounded PostgreSQL operator estimates without raw plan details.
 * @baseline ADR-0064: Substrait remains the semantic authority.
 * @decision Return only typed estimates and fingerprints for a pair of authorized SQL projections.
 * @consequence Only public source labels and typed estimates can accompany the scoped fingerprints.
 * @version 1.0.0
 */
import { z } from 'zod';

import { isSha256HexString } from '../../utils/contractPrimitives.js';
import { WorkspaceGraphDraftScopeSchema } from '../planner/WorkspaceGraphDraft.v1.js';
import { ConnectionRefSchema } from '../source-import/ConnectedSourceRef.v1.js';

export const POSTGRES_PLAN_OPERATOR_LIMIT = 128;
const digest = z.string().refine(isSha256HexString);
export const PostgresPlanSourceSchema = z.string().regex(/^[A-Za-z_][A-Za-z0-9_$]{0,62}$/);
const operator = z
  .object({
    kind: z.enum([
      'Result',
      'ProjectSet',
      'Append',
      'Merge Append',
      'Recursive Union',
      'BitmapAnd',
      'BitmapOr',
      'Nested Loop',
      'Merge Join',
      'Hash Join',
      'Seq Scan',
      'Sample Scan',
      'Index Scan',
      'Index Only Scan',
      'Bitmap Index Scan',
      'Bitmap Heap Scan',
      'Tid Scan',
      'Tid Range Scan',
      'Subquery Scan',
      'Function Scan',
      'Table Function Scan',
      'Values Scan',
      'CTE Scan',
      'Named Tuplestore Scan',
      'WorkTable Scan',
      'Foreign Scan',
      'Materialize',
      'Memoize',
      'Sort',
      'Incremental Sort',
      'Group',
      'Aggregate',
      'WindowAgg',
      'Unique',
      'Gather',
      'Gather Merge',
      'Hash',
      'SetOp',
      'Limit',
    ]),
    source: PostgresPlanSourceSchema.optional(),
    depth: z.number().int().nonnegative().lt(POSTGRES_PLAN_OPERATOR_LIMIT),
    estimatedRows: z.number().int().nonnegative(),
    totalCost: z.number().nonnegative(),
  })
  .strict();

const plan = z
  .object({
    sqlSha256: digest,
    planSha256: digest,
    operators: z
      .array(operator)
      .min(1)
      .max(POSTGRES_PLAN_OPERATOR_LIMIT)
      .refine(
        (nodes) =>
          nodes.every(({ depth }, i) =>
            i === 0 ? depth === 0 : depth > 0 && depth <= nodes[i - 1]!.depth + 1
          ),
        'Expected a single ordered operator tree.'
      ),
  })
  .strict();

export const PostgresPlanObservationSchema = z
  .object({
    observedAt: z.iso.datetime(),
    serverVersion: z.string().regex(/^\d{5,6}$/),
    settings: z
      .object({ randomPageCost: z.number().nonnegative(), seqPageCost: z.number().nonnegative() })
      .strict(),
    original: plan,
    readable: plan,
  })
  .strict();

export const PostgresTargetPlanSchema = PostgresPlanObservationSchema.partial({ readable: true });
export type PostgresTargetPlan = z.infer<typeof PostgresTargetPlanSchema>;

export const PostgresPlanComparisonSchema = PostgresPlanObservationSchema.extend({
  scope: WorkspaceGraphDraftScopeSchema,
  connectionRef: ConnectionRefSchema.extend({ provider: z.literal('postgres') }),
});

export type PostgresPlanObservation = z.infer<typeof PostgresPlanObservationSchema>;
export type PostgresPlanComparison = z.infer<typeof PostgresPlanComparisonSchema>;
