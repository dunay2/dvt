/**
 * Owned concern: bind an immutable planner observation to the exact authorized Canvas projection.
 * @baseline ADR-0064: Substrait owns model identity.
 * @decision The client may identify a projection but cannot supply SQL or planner options.
 * @consequence A recorded plan can be recovered independently of a later provider observation.
 * @version 1.0.0
 */
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { z } from 'zod';

import { isSha256HexString } from '../../utils/contractPrimitives.js';
import { WorkspaceGraphDraftScopeSchema } from '../planner/WorkspaceGraphDraft.v1.js';
import { ConnectionRefSchema } from '../source-import/ConnectedSourceRef.v1.js';

import { PostgresTargetPlanSchema } from './PostgresPlanComparison.v1.js';
import {
  TransformSqlProjectionRequestSchema,
  type TransformSqlProjectionResponse,
} from './TransformSqlProjection.v1.js';

const digest = z.string().refine(isSha256HexString);
export const CanvasPostgresPlanSubjectSchema = TransformSqlProjectionRequestSchema.omit({
  presentation: true,
}).extend({
  draftRevision: z.string().trim().min(1).max(256),
  sqlSha256: digest,
  readableSqlSha256: digest.optional(),
  provenanceSha256: digest,
});
export type CanvasPostgresPlanSubject = z.infer<typeof CanvasPostgresPlanSubjectSchema>;
export const RecordCanvasPostgresPlanSchema = CanvasPostgresPlanSubjectSchema.extend({
  requestId: z.uuid().toLowerCase(),
});
export type RecordCanvasPostgresPlanRequest = z.infer<typeof RecordCanvasPostgresPlanSchema>;

export function canvasPostgresPlanSubject(
  projection: TransformSqlProjectionResponse
): CanvasPostgresPlanSubject {
  const {
    canvasId,
    transformNodeId,
    draftRevision,
    semanticPlanSha256,
    relationId,
    sql,
    provenance,
    presentation,
  } = projection;
  return CanvasPostgresPlanSubjectSchema.parse({
    canvasId,
    transformNodeId,
    draftRevision,
    semanticPlanSha256,
    ...(relationId === undefined ? {} : { relationId }),
    sqlSha256: sha256HexUtf8(sql),
    provenanceSha256: sha256HexUtf8(jcsCanonicalize(provenance)),
    ...(presentation?.status === 'rewritten'
      ? { readableSqlSha256: sha256HexUtf8(presentation.sql) }
      : {}),
  });
}

export const CanvasPostgresPlanEvidenceSchema = z
  .object({
    schemaVersion: z.literal('canvas-postgres-plan.v1'),
    subject: CanvasPostgresPlanSubjectSchema,
    scope: WorkspaceGraphDraftScopeSchema,
    connectionRef: ConnectionRefSchema.extend({ provider: z.literal('postgres') }),
    requestId: z.uuid(),
    explain: z.literal('FORMAT JSON'),
    observation: PostgresTargetPlanSchema,
  })
  .strict()
  .refine(
    ({ subject, observation }) =>
      subject.sqlSha256 === observation.original.sqlSha256 &&
      subject.readableSqlSha256 === observation.readable?.sqlSha256,
    'Expected the original and exactly the requested SQL variant.'
  );
export type CanvasPostgresPlanEvidence = z.infer<typeof CanvasPostgresPlanEvidenceSchema>;
export const CANVAS_POSTGRES_PLAN_HISTORY_LIMIT = 20;
export const CanvasPostgresPlanHistorySchema = z
  .array(CanvasPostgresPlanEvidenceSchema)
  .max(CANVAS_POSTGRES_PLAN_HISTORY_LIMIT);
