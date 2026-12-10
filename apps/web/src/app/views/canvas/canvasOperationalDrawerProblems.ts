/** Project Canvas readiness into the existing Problems actions. */
import type { OperationalDrawerProblem } from '../../components/shell/operationalDrawerContributionStore';
import type { PlanRunReadinessBlocker, PlanRunReadinessReadModel } from './canvasPlanReadiness';
import { resolvePlanRunReadinessBlockerMessage } from './canvasReadinessPresentation';
import type { CanvasViewCopy } from './copy';

function resolveReadinessProblemAction({
  blocker,
  recover,
  preview,
  copy,
}: Readonly<{
  blocker: PlanRunReadinessBlocker;
  recover?: () => void;
  preview?: () => void;
  copy: CanvasViewCopy;
}>): OperationalDrawerProblem['action'] {
  if (blocker !== 'plan_integrity') return null;
  if (recover != null)
    return { label: copy.canvasPreviewReviewOutputs, onAction: recover, returnToWorkspace: true };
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
    action: resolveReadinessProblemAction({ blocker, recover, preview, copy }),
  };
}
