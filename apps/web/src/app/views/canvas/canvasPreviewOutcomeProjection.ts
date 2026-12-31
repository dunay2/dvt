import { DVT_REJECTIONS, EXECUTABILITY_REJECTION_CODES } from '@dvt/contracts';

import type { PlanPreviewOutcome, PreviewAffectedModel } from '../../ports/plans';
import type { PlanViewModel } from '../../types/plans';
import type { CanvasOutputReview } from './canvasDvtPreviewProjection';
import type { PlanRunReadinessBlocker } from './canvasPlanReadiness';

const CAPABILITY_REJECTION_CODES = new Set([
  'MISSING_CAPABILITY',
  'POLICY_UNSUPPORTED',
  'INVALID_STEP_KIND',
]);
const KNOWN_EXECUTABILITY_REJECTION_CODES = new Set<string>(EXECUTABILITY_REJECTION_CODES);

export type CanvasPreviewOutcomeDiagnostic = Readonly<{
  code: string;
  cause?: string;
  reason?: string;
  affectedModel?: PreviewAffectedModel;
}>;

export type CanvasPreviewOutcomeProjection = Readonly<{
  currentPlan: PlanViewModel | null;
  readinessBlocker: PlanRunReadinessBlocker | null;
  diagnostic: CanvasPreviewOutcomeDiagnostic | null;
}>;

function projectDiagnostic(
  diagnostic: CanvasPreviewOutcomeDiagnostic,
  knownCode: boolean
): CanvasPreviewOutcomeDiagnostic {
  if (!knownCode) {
    return { code: diagnostic.code };
  }

  return {
    code: diagnostic.code,
    ...(diagnostic.cause ? { cause: diagnostic.cause } : {}),
    ...(diagnostic.reason ? { reason: diagnostic.reason } : {}),
    ...(diagnostic.affectedModel ? { affectedModel: diagnostic.affectedModel } : {}),
  };
}

export function projectCanvasPreviewOutcome(
  outcome: PlanPreviewOutcome
): CanvasPreviewOutcomeProjection {
  switch (outcome.kind) {
    case 'accepted':
      return {
        currentPlan: outcome.plan,
        readinessBlocker: null,
        diagnostic: null,
      };
    case 'selection-rejected':
      return {
        currentPlan: null,
        readinessBlocker: 'plan_integrity',
        diagnostic: projectDiagnostic(
          {
            ...outcome.rejection,
            ...(outcome.affectedModel ? { affectedModel: outcome.affectedModel } : {}),
          },
          outcome.rejection.code === 'REJECTED'
        ),
      };
    case 'plan-invalid':
      return {
        currentPlan: outcome.plan,
        readinessBlocker: CAPABILITY_REJECTION_CODES.has(outcome.validation.code)
          ? 'capability_mismatch'
          : 'plan_integrity',
        diagnostic: projectDiagnostic(
          outcome.validation,
          KNOWN_EXECUTABILITY_REJECTION_CODES.has(outcome.validation.code)
        ),
      };
    default: {
      const unsupportedOutcome = outcome as { readonly kind?: unknown };
      return {
        currentPlan: null,
        readinessBlocker: 'plan_integrity',
        diagnostic: {
          code: 'UNKNOWN_PREVIEW_OUTCOME',
          ...(typeof unsupportedOutcome.kind === 'string'
            ? { cause: unsupportedOutcome.kind }
            : {}),
        },
      };
    }
  }
}

export function doesPreviewOutcomeOwnPlan(
  outcome: PlanPreviewOutcome,
  currentPlan: PlanViewModel | null
): boolean {
  if (outcome.kind === 'selection-rejected') {
    return currentPlan == null;
  }

  return (
    currentPlan?.planId === outcome.plan.planId &&
    currentPlan.planRef?.sha256 === outcome.plan.planRef.sha256
  );
}

export function attachSelectionIntentToOutcome(
  outcome: PlanPreviewOutcome,
  selection: {
    readonly review?: CanvasOutputReview;
    readonly selectionMode: 'explicit' | 'workspace';
    readonly requestedRootNodeIds: readonly string[];
    readonly derivedDependencyNodeIds: readonly string[];
    readonly scopedNodeIds: readonly string[];
  }
): PlanPreviewOutcome {
  if (outcome.kind === 'selection-rejected') {
    const outputs = selection.review?.selected;
    if (outputs?.length !== 1) return outcome;
    if (outcome.rejection.cause !== DVT_REJECTIONS.runDispositionUnsupported.cause) return outcome;
    const { id: nodeId, name } = outputs[0]!;
    return { ...outcome, affectedModel: { nodeId, name } };
  }

  return {
    ...outcome,
    plan: {
      ...outcome.plan,
      preview: {
        ...(outcome.plan.preview ?? {}),
        selectionIntent: {
          mode: selection.selectionMode,
          requestedRootNodeIds: [...selection.requestedRootNodeIds],
          derivedDependencyNodeIds: [...selection.derivedDependencyNodeIds],
          authorizedScopeNodeIds: [...selection.scopedNodeIds],
        },
      },
    },
  };
}
