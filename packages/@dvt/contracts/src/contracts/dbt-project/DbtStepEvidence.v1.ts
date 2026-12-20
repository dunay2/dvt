/** Bound and classify native dbt observations before publication and again on read. */
import { z } from 'zod';

export const DBT_DIAGNOSTIC_KIND = 'dbt-step-diagnostics.v1';
export const DBT_DIAGNOSTIC_MAX_BYTES = 65536;
export const DBT_MAX_EVENTS = 100;
export const DBT_MAX_LINE_BYTES = 8192;

export const DbtEventNameSchema = z.enum([
  'MainReportVersion',
  'AdapterRegistered',
  'LogStartLine',
  'LogModelResult',
  'LogTestResult',
  'LogSnapshotResult',
  'LogSeedResult',
  'LogFreshnessResult',
  'LogHookStartLine',
  'LogHookEndLine',
  'LogFinishedModels',
  'EndOfRunSummary',
  'RunResultFailure',
  'RunResultError',
  'RunResultWarning',
  'NoNodesForSelectionCriteria',
  'MainEncounteredError',
  'RunResultNoMessage',
  'CompileComplete',
  'CatalogGenerationComplete',
  'Other',
]);
export const DbtNativeEventSchema = z
  .object({
    at: z.string().max(32).datetime(),
    code: z.string().regex(/^[A-Z][0-9]{3}$/u),
    level: z.enum(['info', 'warn', 'error', 'debug']),
    name: DbtEventNameSchema,
  })
  .strict();

const count = z.number().int().safe().nonnegative();
const id = z.string().min(1).max(512);
const hash = z.string().regex(/^[0-9a-f]{64}$/u);
export const DbtObservedResultSchema = z
  .object({
    status: z.enum(['success', 'pass', 'fail', 'warn', 'error', 'skipped', 'runtime error']),
    durationMs: z.number().finite().nonnegative().optional(),
    failures: count.optional(),
    rowsAffected: count.optional(),
  })
  .strict();
export const DbtObservationsSchema = z
  .object({
    dbtVersion: z
      .string()
      .regex(/^\d{1,3}\.\d{1,3}\.\d{1,4}$/u)
      .optional(),
    invocationId: z.string().uuid().optional(),
    events: z.array(DbtNativeEventSchema).max(DBT_MAX_EVENTS),
    malformed: count.max(65535),
    truncated: z.boolean(),
    result: DbtObservedResultSchema.optional(),
  })
  .strict();
export const DbtStepEvidenceSchema = z
  .object({
    schemaVersion: z.literal(DBT_DIAGNOSTIC_KIND),
    tenantId: id,
    projectId: id,
    environmentId: id,
    runId: id,
    planId: id,
    planVersion: id,
    planSha256: hash,
    stepId: id,
    logicalAttemptId: count.positive(),
    activityAttempt: count.positive(),
    command: z.enum(['run', 'test', 'seed', 'snapshot']),
    outcome: z.enum(['COMPLETED', 'FAILED']),
    startedAt: z.string().datetime(),
    finishedAt: z.string().datetime(),
    observations: DbtObservationsSchema,
    failureSampleAvailable: z.boolean().optional(),
  })
  .strict();

export type DbtNativeEvent = z.infer<typeof DbtNativeEventSchema>;
export type DbtObservedResult = z.infer<typeof DbtObservedResultSchema>;
export type DbtObservations = z.infer<typeof DbtObservationsSchema>;
export type DbtStepEvidence = z.infer<typeof DbtStepEvidenceSchema>;
