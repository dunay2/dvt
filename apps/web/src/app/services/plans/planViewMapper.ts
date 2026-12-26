/** Map a validated plan or preview into the workbench read model. */
import {
  KNOWN_STEP_KINDS,
  PREVIEW_PROFILE,
  type ExecutionPlan as ContractExecutionPlan,
  type parsePlanPreviewPersistResponse,
  type parsePlanPreviewRejectedOutcome,
} from '@dvt/contracts';

import type { PlanRef } from '../../types/engine';
import type {
  PlanStepPoliciesViewModel,
  PlanStepViewModel,
  PlanViewModel,
} from '../../types/plans';
import { asNumber, asString, asRecord, asStringArray } from './planApiDecoders';

type PlanPreviewView = NonNullable<PlanViewModel['preview']>;
type PlanStep = ContractExecutionPlan['steps'][number];

function mapStepPolicies(
  step: PlanStep,
  config: Record<string, unknown>
): PlanStepPoliciesViewModel {
  const policies = asRecord(config.policies ?? config.policy) ?? {};
  const maxAttempts = asNumber(asRecord(asRecord(step)?.retryPolicy)?.maxAttempts);
  return {
    retries: maxAttempts === undefined ? undefined : Math.max(maxAttempts - 1, 0),
    timeout:
      asNumber(policies.timeoutSec) ?? asNumber(policies.timeout) ?? asNumber(config.timeout),
    concurrency:
      step.kind === KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD
        ? asNumber(asRecord(config.concurrency)?.maxInFlight)
        : (asNumber(policies.maxConcurrency) ??
          asNumber(policies.concurrency) ??
          asNumber(config.concurrency)),
    warehouse: asString(policies.warehouse) ?? asString(config.warehouse),
  };
}
function mapStep(step: PlanStep, profile: string | undefined): PlanStepViewModel {
  const config = asRecord(step.stepTypeConfig) ?? {};
  const nodes = asStringArray(config.nodeIds);
  if (!nodes.length && profile === PREVIEW_PROFILE.plannerGenericV1) nodes.push(step.stepId);
  return {
    id: step.stepId,
    type: step.kind,
    name: asString(config.name) ?? step.kind,
    nodes,
    ...(step.dependsOn.length ? { dependsOn: [...step.dependsOn] } : {}),
    policies: mapStepPolicies(step, config),
  };
}

function mapDecision(decision: NonNullable<ContractExecutionPlan['decisions']>[number]) {
  if (decision.status !== 'PARTIAL') return { ...decision };
  return {
    ...decision,
    includedNodeIds: [...decision.includedNodeIds],
    excludedNodeIds: [...decision.excludedNodeIds],
  };
}

export function mapContractPlanToUi(
  contractPlan: ContractExecutionPlan,
  planRef: PlanRef,
  preview?: PlanPreviewView,
  previewProfile?: string
): PlanViewModel & { readonly planRef: PlanRef } {
  const tags = contractPlan.observability?.tags ?? {};
  const extra = contractPlan.observability?.extra ?? {};
  const adapter = asString(tags.adapter) ?? 'unknown';
  const target = contractPlan.metadata.ownership?.environmentId ?? 'default';
  const estimatedCost = asNumber(extra.estimatedCost) ?? asNumber(extra.costUsd);

  return {
    planId: contractPlan.metadata.planId,
    planVersion: contractPlan.metadata.planVersion,
    planRef,
    generatedAt: contractPlan.metadata.createdAtIso,
    adapter,
    target,
    estimatedCost,
    capabilities: [],
    ...(contractPlan.decisions && { decisions: contractPlan.decisions.map(mapDecision) }),
    ...(preview && { preview }),
    steps: contractPlan.steps.map((step) => mapStep(step, previewProfile)),
  };
}

export function mapPreviewPayloadToUi(
  preview:
    | ReturnType<typeof parsePlanPreviewPersistResponse>
    | Extract<ReturnType<typeof parsePlanPreviewRejectedOutcome>, { readonly kind: 'plan-invalid' }>
): PlanViewModel & { readonly planRef: PlanRef } {
  return mapContractPlanToUi(
    preview.plan,
    preview.planRef,
    {
      ...(preview.planSummary
        ? {
            summary: {
              executor: preview.planSummary.executor,
              nodeCount: preview.planSummary.nodeCount,
              stepCount: preview.planSummary.stepCount,
              sourceTables: [...preview.planSummary.sourceTables],
              sinkTables: [...preview.planSummary.sinkTables],
            },
          }
        : {}),
      persisted: {
        planRecordId: preview.persisted.planRecordId,
        canonicalPlanSha256: preview.persisted.canonicalPlanSha256,
      },
      ...(preview.provenance ? { provenance: preview.provenance } : {}),
    },
    preview.previewProfile
  );
}
