import { z } from 'zod';

import { CONTRACTS_ERROR_CODE, DvtContractError } from '../../errorContract.js';

import type { ExecutionStepRetryPolicyV1 } from './ExecutionPlan.v1.js';
import type { ExecutabilityValidationResult } from './PlanExecutabilityValidation.v1.js';

/**
 * Canonical retry vocabulary for planner-authored runtime-neutral policy.
 *
 * `maxAttempts` counts total attempts, including the initial execution.
 */
export const MAX_RETRY_POLICY_ATTEMPTS = 20;

export const RetryPolicySchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('at-most-once'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('at-most-N'),
      maxAttempts: z.number().int().min(2).max(MAX_RETRY_POLICY_ATTEMPTS),
    })
    .strict(),
]);

/**
 * Canonical timeout vocabulary for planner-authored runtime-neutral policy.
 *
 * Stage 1.1 models a single end-to-end execution budget, not separate
 * scheduling and execution timeout classes.
 */
export const TimeoutPolicySchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('unbounded'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('budget'),
      maxSeconds: z.number().int().positive(),
    })
    .strict(),
]);

/**
 * Canonical concurrency vocabulary for planner-authored runtime-neutral policy.
 *
 * The workflow applies one step admission limit per Run. Worker process
 * capacity belongs to the deployment.
 */
export const ConcurrencyPolicySchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('sequential'),
    })
    .strict(),
  z
    .object({
      kind: z.literal('bounded'),
      maxParallel: z.number().int().min(2),
    })
    .strict(),
  z
    .object({
      kind: z.literal('unbounded'),
    })
    .strict(),
]);

export type RetryPolicy = z.infer<typeof RetryPolicySchema>;
export type TimeoutPolicy = z.infer<typeof TimeoutPolicySchema>;
export type ConcurrencyPolicy = z.infer<typeof ConcurrencyPolicySchema>;

export const PlannerPolicyClassSetSchema = z
  .object({
    retry: RetryPolicySchema.optional(),
    timeout: TimeoutPolicySchema.optional(),
    concurrency: ConcurrencyPolicySchema.optional(),
  })
  .strict();

export type PlannerPolicyClassSet = z.infer<typeof PlannerPolicyClassSetSchema>;
export type PlannerPolicyClassSetSchemaT = PlannerPolicyClassSet;

export type PlannerPolicyCategory = 'retry' | 'timeout' | 'concurrency';

export type PlannerPolicyValue = RetryPolicy | TimeoutPolicy | ConcurrencyPolicy;

export interface UnsupportedPlannerPolicyDetails<
  TPolicy extends PlannerPolicyValue = PlannerPolicyValue,
> {
  adapterId?: string;
  policyType: PlannerPolicyCategory;
  policy: TPolicy;
  reason: string;
}

/**
 * Typed failure for adapters that cannot faithfully honor a canonical planner
 * policy.
 *
 * The executability boundary can report the rejected class and reason
 * via `policyErrorToExecutabilityResult`.
 */
export class UnsupportedPlannerPolicyError<
  TPolicy extends PlannerPolicyValue = PlannerPolicyValue,
> extends DvtContractError<'UNSUPPORTED_PLANNER_POLICY'> {
  readonly code = CONTRACTS_ERROR_CODE.UNSUPPORTED_PLANNER_POLICY;

  constructor(readonly details: UnsupportedPlannerPolicyDetails<TPolicy>) {
    super(CONTRACTS_ERROR_CODE.UNSUPPORTED_PLANNER_POLICY, 'UNSUPPORTED_PLANNER_POLICY', {
      messageParams: {
        ...(details.adapterId === undefined ? {} : { adapterId: details.adapterId }),
        policyType: details.policyType,
        policyKind: details.policy.kind,
        reason: details.reason,
      },
      details,
    });
    this.name = 'UnsupportedPlannerPolicyError';
    this.details = details;
  }
}

// ── Resolved policy seam ─────────────────────────────────────────────────────

/**
 * Resolved policy state for a single step, produced by the planner after
 * mapping `PlannerPolicyClassSet` to runtime-neutral execution parameters.
 *
 * This is the type consumed by `StepFactory` implementers. It represents
 * what the planner has decided before adapter-specific translation. Retry
 * semantics are now materialized as a canonical per-step retry/backoff
 * profile on `ExecutionStep.retryPolicy`.
 */
export interface ResolvedPolicies {
  stepTimeoutMs?: number;
  retryPolicy?: ExecutionStepRetryPolicyV1;
  concurrency?: {
    maxInFlight: number;
  };
}

// ── Executability result integration ─────────────────────────────────────────

/**
 * Project a rejected policy into the canonical POLICY_UNSUPPORTED result.
 *
 * @param err       - The caught `UnsupportedPlannerPolicyError`.
 * @param planId    - Canonical plan identifier from the `PlanRef`.
 * @param adapterId - Target adapter identifier (e.g. `'temporal'`).
 */
export function policyErrorToExecutabilityResult(
  err: UnsupportedPlannerPolicyError,
  planId: string,
  adapterId: string
): ExecutabilityValidationResult & { status: 'ERROR' } {
  return {
    status: 'ERROR',
    planId,
    adapterId,
    code: 'POLICY_UNSUPPORTED',
    degradable: false,
    reason: err.message,
    cause: `${err.details.policyType}:${err.details.policy.kind}`,
  };
}
