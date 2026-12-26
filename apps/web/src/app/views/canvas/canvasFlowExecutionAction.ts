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

function recoveryLabel(
  count: number,
  copy: CanvasViewCopy,
  review: PlanRunReadinessReadModel['outputReview']
) {
  if (review?.missing?.length) return copy.previewReviewPlan;
  if (count === 0) return copy.previewReviewInputs;
  return count === 1 ? copy.previewReviewPlan : copy.previewChooseOutputAction;
}

function outputDecision({ activeModelId, planRunReadiness }: Inputs, copy: CanvasViewCopy) {
  const { outputReview, diagnostic } = planRunReadiness;
  const count = diagnostic?.outputCandidates?.length;
  if (count != null) {
    return {
      reason: 'choose' as const,
      label: recoveryLabel(count, copy, outputReview),
      detail: planRunReadiness.summary,
    };
  }
  if (!outputReview || !activeModelId) return undefined;
  return selectedDestination(outputReview, activeModelId, copy);
}

function selectedDestination(
  outputReview: NonNullable<PlanRunReadinessReadModel['outputReview']>,
  activeModelId: string,
  copy: CanvasViewCopy
) {
  if (
    outputReview.selected.some(
      (item) => item.id === activeModelId || item.modelId === activeModelId
    )
  )
    return undefined;
  const names = outputReview.selected.map((item) => item.name).join(', ');
  return {
    reason: 'different' as const,
    label: copy.previewReviewDestination.replace('{output}', () => names),
    detail: copy.previewDifferentModel.replace('{output}', () => names),
  };
}

function describeDestination(inputs: Inputs, copy: CanvasViewCopy) {
  const output = inputs.planRunReadiness.outputReview;
  if (!inputs.canPlan || !output) return undefined;
  return (
    output.selected.map((item) => item.name).join(', ') +
    ' → ' +
    describePlanScope(output, copy).targets
  );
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
