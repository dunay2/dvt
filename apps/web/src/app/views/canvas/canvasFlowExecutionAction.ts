/** Project existing plan authority into one next action for the command bar and Problems. */
import type { CanvasViewCopy } from './canvasCopy.types';
import type { PlanRunReadinessReadModel } from './canvasPlanReadiness';

import { describePlanScope } from './canvasReadinessPresentation';

type Inputs = Readonly<{
  canPlan: boolean;
  activeModelId?: string;
  planRunReadiness: PlanRunReadinessReadModel;
  onReviewPreviewOutput?: () => void;
}>;

function recoveryLabel(count: number, copy: CanvasViewCopy) {
  if (count === 0) return copy.previewReviewInputs;
  return count === 1 ? copy.previewReviewPlan : copy.previewChooseOutputAction;
}

function outputDecision({ activeModelId, planRunReadiness }: Inputs, copy: CanvasViewCopy) {
  const { outputReview, diagnostic } = planRunReadiness;
  const count = diagnostic?.outputCandidates?.length;
  if (count != null) {
    return {
      reason: 'choose' as const,
      label: recoveryLabel(count, copy),
      detail: planRunReadiness.summary,
    };
  }
  const output = outputReview?.selected;
  if (!output || !activeModelId) return undefined;
  if ([output.id, output.modelId].includes(activeModelId)) return undefined;
  return {
    reason: 'different' as const,
    label: copy.previewReviewDestination.replace('{output}', () => output.name),
    detail: copy.previewDifferentModel.replace('{output}', () => output.name),
  };
}

function describeDestination(inputs: Inputs, copy: CanvasViewCopy) {
  const output = inputs.planRunReadiness.outputReview;
  if (!inputs.canPlan || !output) return undefined;
  return output.selected.name + ' → ' + describePlanScope(output, copy).targets;
}

export function resolveFlowExecutionReview(inputs: Inputs, copy: CanvasViewCopy) {
  const { canPlan, onReviewPreviewOutput } = inputs;
  const destination = describeDestination(inputs, copy);
  const decision = outputDecision(inputs, copy);
  const review =
    decision && canPlan && onReviewPreviewOutput
      ? { ...decision, onReview: onReviewPreviewOutput }
      : undefined;
  const mismatch =
    decision?.reason === 'different' && canPlan
      ? {
          id: 'different_flow_output',
          severity: 'warning' as const,
          message: decision.detail,
          detail: destination ?? copy.previewOutputLabel,
          action: review
            ? { label: review.label, onAction: review.onReview, returnToWorkspace: true as const }
            : null,
        }
      : undefined;
  return { destination, review, mismatch, blocked: decision != null };
}
