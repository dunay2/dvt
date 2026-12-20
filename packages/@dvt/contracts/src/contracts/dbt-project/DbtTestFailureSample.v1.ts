/** Native failed rows have an independent grant and never enter a run event. */
import { sha256HexUtf8 } from '@dvt/crypto';
import { z } from 'zod';

import { DbtStepEvidenceSchema } from './DbtStepEvidence.v1.js';

export const DBT_SAMPLE_MAX_BYTES = 16 * 1024;
export const DBT_SAMPLE_MAX_ROWS = 10;
export const DBT_SAMPLE_MARKER = '_raven_invocation_id';
export const DbtAuditIdentifierSchema = z.string().regex(/^[a-z][a-z0-9_]{0,62}$/u);
const column = DbtAuditIdentifierSchema.refine(
  (name) =>
    !/(password|secret|token|credential|private_key|api_key|passwd|authorization)/u.test(name)
);
export const DbtSampleColumnsSchema = z
  .array(column)
  .min(1)
  .max(8)
  .refine((columns) => new Set(columns).size === columns.length);
const decimal = z
  .string()
  .max(128)
  .regex(/^-?\d+(?:\.\d+)?$/u);
const cell = z.union([decimal, z.string().date(), z.boolean(), z.null()]);
export const DbtTestFailureSampleSchema = z
  .object({
    invocationId: z.string().uuid(),
    columns: DbtSampleColumnsSchema,
    rows: z.array(z.array(cell).min(1).max(8)).min(1).max(DBT_SAMPLE_MAX_ROWS),
    truncated: z.boolean(),
  })
  .strict()
  .refine((input) => input.rows.every((row) => row.length === input.columns.length));

const digest = DbtStepEvidenceSchema.shape.planSha256;
export const StoredDbtStepEvidenceSchema = DbtStepEvidenceSchema.extend({
  failureSampleRef: z
    .object({ sha256: digest, sizeBytes: z.number().int().positive().max(DBT_SAMPLE_MAX_BYTES) })
    .strict()
    .optional(),
});

export const DbtSampleIdentitySchema = DbtStepEvidenceSchema.pick({
  tenantId: true,
  projectId: true,
  environmentId: true,
  runId: true,
  planId: true,
  planVersion: true,
  planSha256: true,
  stepId: true,
  logicalAttemptId: true,
  activityAttempt: true,
});

export const StoredDbtTestFailureSampleSchema = z
  .object({
    schemaVersion: z.literal('dbt-test-failure-sample.v1'),
    identity: DbtSampleIdentitySchema,
    connectionId: z.string().min(1).max(512),
    bindingSha256: digest,
    sample: DbtTestFailureSampleSchema,
  })
  .strict();

export function dbtSampleBindingHash(
  connection: Readonly<{ connectionId: string; credentialRef: string; database: string }>
): string {
  const { connectionId, credentialRef, database } = connection;
  return sha256HexUtf8(JSON.stringify([connectionId, credentialRef, database]));
}

export type DbtTestFailureSample = z.infer<typeof DbtTestFailureSampleSchema>;
export type StoredDbtTestFailureSample = z.infer<typeof StoredDbtTestFailureSampleSchema>;
export type StoredDbtStepEvidence = z.infer<typeof StoredDbtStepEvidenceSchema>;
