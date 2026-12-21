/** Project Canvas readiness into the existing Problems actions. */
import type { OperationalDrawerProblem } from '../../components/shell/operationalDrawerContributionStore';
import type { PlanRunReadinessBlocker, PlanRunReadinessReadModel } from './canvasPlanReadiness';
import { resolvePlanRunReadinessBlockerMessage } from './canvasReadinessPresentation';
import type { CanvasViewCopy } from './copy';

export function resolveDrawerReadinessBlockers(
  readiness: PlanRunReadinessReadModel
): readonly PlanRunReadinessBlocker[] {
  if (readiness.status === 'ready') return [];
  const { blockers } = readiness;
  return blockers.length > 0 ? blockers : ['plan_integrity'];
}

export function buildReadinessProblems({
  blockers,
  canPreviewExecutionPlan,
  planRunReadiness,
  labelBlocker,
  copy,
  onPreviewExecutionPlan,
  onReviewPreviewOutput,
  canPlan,
}: Readonly<{
  blockers: readonly PlanRunReadinessBlocker[];
  canPreviewExecutionPlan: boolean;
  planRunReadiness: PlanRunReadinessReadModel;
  labelBlocker: (blocker: PlanRunReadinessBlocker) => string;
  copy: CanvasViewCopy;
  onPreviewExecutionPlan: () => void;
  onReviewPreviewOutput?: () => void;
  canPlan: boolean;
}>): readonly OperationalDrawerProblem[] {
  if (planRunReadiness.status === 'ready') {
    return [];
  }

  const candidateRecovery =
    canPlan && planRunReadiness.diagnostic?.outputCandidates != null
      ? onReviewPreviewOutput
      : undefined;
  return blockers.map((blocker) =>
    resolveReadinessProblem({
      blocker,
      planRunReadiness,
      labelBlocker,
      copy,
      recover: candidateRecovery,
      preview: canPreviewExecutionPlan ? onPreviewExecutionPlan : undefined,
    })
  );
}

function resolveReadinessProblemAction({
  blocker,
  recover,
  preview,
  copy,
  noOutputs,
}: Readonly<{
  blocker: PlanRunReadinessBlocker;
  noOutputs: boolean;
  recover?: () => void;
  preview?: () => void;
  copy: CanvasViewCopy;
}>): OperationalDrawerProblem['action'] {
  if (blocker !== 'plan_integrity') return null;
  if (recover != null)
    return {
      label: noOutputs ? copy.previewReviewInputs : copy.canvasPreviewReviewOutputs,
      onAction: recover,
      returnToWorkspace: true,
    };
  return preview == null ? null : { label: copy.operationalDrawerPreviewAction, onAction: preview };
}

export function resolveReadinessProblem({
  blocker,
  planRunReadiness,
  labelBlocker,
  copy,
  recover,
  preview,
}: Readonly<{
  blocker: PlanRunReadinessBlocker;
  planRunReadiness: PlanRunReadinessReadModel;
  labelBlocker: (blocker: PlanRunReadinessBlocker) => string;
  copy: CanvasViewCopy;
  recover?: () => void;
  preview?: () => void;
}>): OperationalDrawerProblem {
  return {
    id: blocker,
    severity:
      blocker === 'authorization_denied'
        ? 'error'
        : blocker === 'draft_saving'
          ? 'info'
          : 'warning',
    message: resolvePlanRunReadinessBlockerMessage(planRunReadiness, blocker, copy),
    detail: labelBlocker(blocker),
    action: resolveReadinessProblemAction({
      blocker,
      recover,
      preview,
      copy,
      noOutputs: planRunReadiness.diagnostic?.outputCandidates?.length === 0,
    }),
  };
}
