/**
 * Owned concern: validate and decode runtime API response fields into typed
 * presentation DTOs, rejecting malformed or unexpected payload shapes early.
 */
import {
  MaterializationEvidenceSchema,
  PlanPreviewSummarySchema,
  RunFailureEvidenceSchema,
  RunStatusSchema,
  TransformationExecutorSchema,
  type RunStatus as ContractRunStatus,
} from '@dvt/contracts';
import { z } from 'zod';

import type {
  MaterializationEvidence,
  RunControlAvailability,
  RunControlUnavailableReason,
  RunDiagnostics,
  RunExecutionEvidence,
  RunExecutor,
  RunFailureEvidence,
  RunPlanExecutionSummary,
  UiRunStatus,
} from '../../ports/runs';

const unavailableReason = z.enum([
  'cancellation_pending',
  'dispatch_pending',
  'run_active',
  'run_cancelled',
  'run_completed',
  'run_terminal',
  'recovery_evidence_unknown',
  'source_adapter_unavailable',
  'source_plan_unavailable',
  'source_context_untrusted',
] as const satisfies readonly RunControlUnavailableReason[]);

const action = z.discriminatedUnion('available', [
  z.object({ available: z.literal(true) }),
  z.object({ available: z.literal(false), reason: unavailableReason }),
]);
const controls = z.object({ cancel: action, recover: action });
const freshness = z.enum(['FRESH', 'STALE', 'UNKNOWN']);

const statusLabels = {
  PENDING: 'pending',
  APPROVED: 'pending',
  RUNNING: 'running',
  PAUSED: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const satisfies Record<ContractRunStatus, UiRunStatus>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function asFiniteInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}

export function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function parseRunControlAvailability(value: unknown): RunControlAvailability | undefined {
  return controls.safeParse(value).data;
}

export function parseRunExecutor(value: unknown): RunExecutor | undefined {
  return TransformationExecutorSchema.safeParse(value).data;
}

export function parseContractRunStatus(value: unknown): ContractRunStatus | undefined {
  return RunStatusSchema.safeParse(value).data;
}

export function parseSnapshotStaleness(value: unknown): 'FRESH' | 'STALE' | 'UNKNOWN' | undefined {
  return freshness.safeParse(value).data;
}

export function mapContractStatusToUi(status: ContractRunStatus | undefined): UiRunStatus {
  return status === undefined ? 'unknown' : statusLabels[status];
}

// Project only the fields of the public Runs port, including for older stored responses.
const materializationFields = MaterializationEvidenceSchema.pick({
  executor: true,
  environmentId: true,
  sinkTable: true,
  rowsWritten: true,
  startedAt: true,
  completedAt: true,
  durationMs: true,
}).strip();

export function parseMaterializationEvidence(value: unknown): MaterializationEvidence | undefined {
  return materializationFields.safeParse(value).data;
}

const planFields = PlanPreviewSummarySchema.strip().extend({
  sourceTables: PlanPreviewSummarySchema.shape.sourceTables.min(1),
  sinkTables: PlanPreviewSummarySchema.shape.sinkTables.min(1),
});

export function parsePlanExecutionSummary(value: unknown): RunPlanExecutionSummary | undefined {
  return planFields.safeParse(value).data;
}

const failureIdentity = RunFailureEvidenceSchema.pick({ stepId: true, failedAt: true }).strip();

function parseFailureEvidence(value: unknown): RunFailureEvidence | undefined {
  if (!isRecord(value)) return undefined;
  const parsed = failureIdentity.safeParse(value);
  if (!parsed.success) return undefined;
  const reason = asString(value.reason);
  const message = asString(value.message);
  return { ...parsed.data, ...(reason && { reason }), ...(message && { message }) };
}

export function parseExecutionEvidence(value: unknown): RunExecutionEvidence | undefined {
  if (!isRecord(value)) return undefined;
  const result: RunExecutionEvidence = {};
  const activeStepId = asString(value.activeStepId);
  const failure = parseFailureEvidence(value.failure);
  const materialization = parseMaterializationEvidence(value.materialization);
  if (activeStepId) result.activeStepId = activeStepId;
  if (failure) result.failure = failure;
  if (materialization) result.materialization = materialization;
  return Object.keys(result).length ? result : undefined;
}

const diagnosticPointer = z.object({
  kind: z.enum(['trace', 'log']),
  label: z.string(),
  value: z.string(),
});

const diagnosticIdentity = z.object({
  runId: z.string(),
  status: RunStatusSchema,
  pointers: z.array(diagnosticPointer).min(1),
});

const contextKeys = ['planId', 'planSha', 'stepId', 'attemptId', 'adapter', 'errorCode'] as const;

export function parseRunDiagnostics(value: unknown): RunDiagnostics | undefined {
  if (!isRecord(value)) return undefined;
  const parsed = diagnosticIdentity.safeParse(value);
  if (!parsed.success) return undefined;
  const result: RunDiagnostics = {
    ...parsed.data,
    status: mapContractStatusToUi(parsed.data.status),
  };
  for (const key of contextKeys) {
    const text = asString(value[key]);
    if (text) result[key] = text;
  }
  const durationMs = asFiniteNumber(value.durationMs);
  if (durationMs !== undefined) result.durationMs = durationMs;
  return result;
}
