/**
 * Owned concern: bind bounded Preview measurements to their exact semantic and PostgreSQL artifacts.
 * @baseline ADR-0064: One pinned semantic authority.
 * @decision The client identifies a model, never statements, subjects outside its scope or arbitrary repetitions.
 * @consequence Each attempt has a permanent identity (request, pair, variant) and safe server evidence.
 * @version 1.0.0
 */
import { z } from 'zod';

import { isSha256HexString } from '../../utils/contractPrimitives.js';
import { DvtSubstraitProfileRefV1Schema } from '../planner/DvtSubstraitProfile.v1.js';
import { WorkspaceGraphDraftScopeSchema } from '../planner/WorkspaceGraphDraft.v1.js';
import { ConnectionRefSchema } from '../source-import/ConnectedSourceRef.v1.js';

import { CanvasPostgresPlanSubjectSchema } from './CanvasPostgresPlanEvidence.v1.js';
import { TRANSFORM_DATA_SAMPLE_MAX_LIMIT } from './TransformDataSample.v1.js';

export const CanvasPostgresExperimentSubjectSchema = CanvasPostgresPlanSubjectSchema.omit({
  relationId: true,
  readableSqlSha256: true,
});
export type CanvasPostgresExperimentSubject = z.infer<typeof CanvasPostgresExperimentSubjectSchema>;

const count = z.int().nonnegative();
const digest = z.string().refine(isSha256HexString);
const ms = z.number().nonnegative();
export const MeasureCanvasPostgresVariantsSchema = z.strictObject({
  subject: CanvasPostgresExperimentSubjectSchema,
  requestId: z.uuid().toLowerCase(),
  limit: z.int().min(1).max(TRANSFORM_DATA_SAMPLE_MAX_LIMIT),
  targetVolume: z.int().positive().optional(),
});
export type MeasureCanvasPostgresVariantsRequest = z.infer<
  typeof MeasureCanvasPostgresVariantsSchema
>;

const attempt = {
  pair: count.max(4),
  variant: z.enum(['A', 'B']),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime(),
  elapsedMs: ms,
};
export const PostgresExperimentAttemptSchema = z.discriminatedUnion('status', [
  z.strictObject({
    ...attempt,
    status: z.literal('ok'),
    planningMs: ms,
    executionMs: ms,
    rows: count.max(TRANSFORM_DATA_SAMPLE_MAX_LIMIT),
    truncated: z.boolean(),
  }),
  z.strictObject({ ...attempt, status: z.enum(['timeout', 'failed']) }),
]);
export type PostgresExperimentAttempt = z.infer<typeof PostgresExperimentAttemptSchema>;

export const postgresPreviewSequence: readonly Pick<
  PostgresExperimentAttempt,
  'variant' | 'pair'
>[] = (['A', 'B', 'A', 'B', 'B', 'A', 'A', 'B', 'B', 'A'] as const).map((variant, i) => ({
  pair: Math.floor(i / 2),
  variant,
}));

const artifact = z.strictObject({ sha256: digest, sizeBytes: z.int().positive() });
const variant = z.strictObject({
  semanticPlanSha256: digest,
  document: artifact,
  sql: artifact,
  statement: artifact,
});
export type PostgresExperimentVariant = z.infer<typeof variant>;
const distribution = z.strictObject({
  rows: count,
  distinctKeys: count,
  nulls: count,
  maxFrequency: count,
  duplicateKeys: count,
});
export type PostgresJoinDistribution = z.infer<typeof distribution>;
const snapshot = z.strictObject({
  version: z.string().regex(/^[0-9]+(?:\.[0-9]+){0,2}$/),
  settingsSha256: digest,
  sourcesSha256: digest,
  snapshotSha256: digest,
  left: distribution,
  right: distribution,
  outputRows: count,
  orderChecked: z.boolean(),
  equivalence: z.enum(['equal', 'columns', 'bag', 'order']),
});
export type PostgresExperimentSnapshot = z.infer<typeof snapshot>;

const range = z
  .strictObject({ lower: ms, median: ms, upper: ms })
  .refine((r) => r.lower <= r.median && r.median <= r.upper);
export type PostgresExperimentRange = z.infer<typeof range>;
const volume = z.strictObject({
  contextSha256: digest,
  volume: count,
  pairs: count,
  failures: count,
  timeouts: count,
  A: range.nullable(),
  B: range.nullable(),
});
export type PostgresExperimentVolume = z.infer<typeof volume>;
const forecast = z.strictObject({
  volume: count,
  from: count,
  to: count,
  A: range,
  B: range,
  evidence: z.array(z.uuid()).min(1).max(20),
});
export type PostgresExperimentForecast = z.infer<typeof forecast>;

export const POSTGRES_PREVIEW_PROTOCOL = {
  instrumentation: 'EXPLAIN (ANALYZE, FORMAT JSON, TIMING OFF, SUMMARY ON)',
  statementTimeoutMs: 3000,
  budgetMs: 30000,
  rule: 'direct-join-emission.v1',
} as const;

const experiment = z.strictObject({
  schemaVersion: z.literal('canvas-postgres-experiment.v1'),
  mode: z.literal('preview'),
  instrumentation: z.literal(POSTGRES_PREVIEW_PROTOCOL.instrumentation),
  statementTimeoutMs: z.literal(POSTGRES_PREVIEW_PROTOCOL.statementTimeoutMs),
  budgetMs: z.literal(POSTGRES_PREVIEW_PROTOCOL.budgetMs),
  rule: z.literal(POSTGRES_PREVIEW_PROTOCOL.rule),
  profile: DvtSubstraitProfileRefV1Schema,
  request: MeasureCanvasPostgresVariantsSchema,
  scope: WorkspaceGraphDraftScopeSchema,
  connectionRef: ConnectionRefSchema.extend({ provider: z.literal('postgres') }),
  variants: z.strictObject({ A: variant, B: variant }),
  parametersSha256: digest,
  startedAt: z.iso.datetime(),
  compilationMs: ms,
  observation: z
    .strictObject({ snapshot, contextSha256: digest, forecast: forecast.optional() })
    .optional(),
  attempts: z.array(PostgresExperimentAttemptSchema).max(postgresPreviewSequence.length),
  status: z.enum(['reserved', 'measuring', 'different', 'completed', 'timeout', 'failed']),
  endedAt: z.iso.datetime().optional(),
  elapsedMs: ms.optional(),
});
export type CanvasPostgresExperiment = z.infer<typeof experiment>;

function matchesOrder({ attempts, request }: CanvasPostgresExperiment): boolean {
  return attempts.every((value, i) => {
    const step = postgresPreviewSequence[i]!;
    if (value.pair !== step.pair || value.variant !== step.variant) return false;
    if (value.status !== 'ok') return i === attempts.length - 1;
    return value.rows <= request.limit && (!value.truncated || value.rows === request.limit);
  });
}

function coherentRun(value: CanvasPostgresExperiment): boolean {
  const { status, attempts, observation } = value;
  const last = attempts.at(-1);
  if (last && observation?.snapshot.equivalence !== 'equal') return false;
  if (last && last.status !== 'ok') return last.status === status;
  return validPhase(value);
}

function validPhase({ status, attempts, observation }: CanvasPostgresExperiment): boolean {
  switch (status) {
    case 'reserved':
      return !observation;
    case 'measuring':
      return observation?.snapshot.equivalence === 'equal';
    case 'different':
      return !!observation && observation.snapshot.equivalence !== 'equal';
    case 'completed':
      return attempts.length === postgresPreviewSequence.length;
    default:
      return true;
  }
}

function boundVariants({
  variants: { A, B },
  request: { subject },
}: CanvasPostgresExperiment): boolean {
  return (
    A.semanticPlanSha256 === subject.semanticPlanSha256 &&
    A.sql.sha256 === subject.sqlSha256 &&
    A.semanticPlanSha256 !== B.semanticPlanSha256 &&
    A.sql.sha256 !== B.sql.sha256 &&
    A.statement.sha256 !== B.statement.sha256
  );
}

function terminalTime({ status, endedAt, elapsedMs }: CanvasPostgresExperiment): boolean {
  const finished = status !== 'reserved' && status !== 'measuring';
  return finished === (endedAt !== undefined) && finished === (elapsedMs !== undefined);
}

export const CanvasPostgresExperimentSchema = experiment
  .refine(boundVariants)
  .refine(matchesOrder)
  .refine(coherentRun)
  .refine(terminalTime);
export const POSTGRES_EXPERIMENT_HISTORY_LIMIT = 20;
export const CanvasPostgresExperimentHistorySchema = z.strictObject({
  experiments: z.array(CanvasPostgresExperimentSchema).max(POSTGRES_EXPERIMENT_HISTORY_LIMIT),
  statements: z.strictObject({ A: z.string().min(1), B: z.string().min(1) }).optional(),
  volumes: z.array(volume).max(POSTGRES_EXPERIMENT_HISTORY_LIMIT),
  contrasts: z
    .array(
      z.strictObject({
        requestId: z.uuid(),
        observedRequestId: z.uuid(),
        measured: volume,
      })
    )
    .max(POSTGRES_EXPERIMENT_HISTORY_LIMIT)
    .optional(),
});
export type CanvasPostgresExperimentHistory = z.infer<typeof CanvasPostgresExperimentHistorySchema>;
