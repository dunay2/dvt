/** Owned concern: bind current Preview evidence and identity to the shared readiness policy. */
import type { PlanViewModel } from '../../types/plans';
import type { PlanPreviewOutcome } from '../../ports/plans';
import type { CanvasRunAdmission } from './canvasRuntimePolicy';
import { observePlanRunReadiness, type PlanRunReadinessEvaluation } from './canvasPlanReadiness';
import type { CanvasExecutionGraphEvaluation } from './canvasExecutionGraph';
import { isDbtProjectFilePreviewProvenanceCurrent } from './dbtProjectFileExecutionStrategy';
import { matchesFlowPlan } from './canvasRunSelection';
import { projectCanvasPreviewOutcome } from './canvasPreviewOutcomeProjection';

export type CanvasExecutionState = Readonly<{
  isCurrentPlanStale: boolean;
  isPreviewOutcomeStale: boolean;
  planRunReadiness: PlanRunReadinessEvaluation;
}>;

export function deriveCanvasExecutionState(
  args: Readonly<{
    graph: CanvasExecutionGraphEvaluation;
    runAdmission: CanvasRunAdmission;
    currentPlan: PlanViewModel | null;
    lastPlannedDraftSignature: string | null;
    latestPreviewOutcome: PlanPreviewOutcome | null;
  }>
): CanvasExecutionState {
  const { graph, currentPlan, lastPlannedDraftSignature } = args;
  const previewProvenanceMismatch = mismatchedPreview(
    graph,
    currentPlan,
    lastPlannedDraftSignature
  );
  const isPreviewOutcomeStale =
    lastPlannedDraftSignature != null && lastPlannedDraftSignature !== graph.draftSignature;
  const isCurrentPlanStale =
    currentPlan != null && (previewProvenanceMismatch || isPreviewOutcomeStale);
  const outcome =
    args.latestPreviewOutcome == null || isPreviewOutcomeStale
      ? null
      : projectCanvasPreviewOutcome(args.latestPreviewOutcome);
  return {
    isCurrentPlanStale,
    isPreviewOutcomeStale,
    planRunReadiness: observePlanRunReadiness({
      runAdmission: args.runAdmission,
      currentPlan,
      isCurrentPlanStale,
      previewProvenanceMismatch,
      executionAvailable: graph.executionAvailable,
      graphFailure: currentGraphFailure(graph, isCurrentPlanStale),
      previewRejection:
        outcome?.readinessBlocker == null
          ? null
          : {
              kind: 'preview',
              blocker: outcome.readinessBlocker,
              diagnostic: outcome.diagnostic,
            },
    }),
  };
}

function currentGraphFailure({ failure }: CanvasExecutionGraphEvaluation, stale: boolean) {
  // A stale plan cannot hide the choices needed to select its replacement.
  if (failure?.cause === 'protected_path_required') return failure;
  return stale ? null : failure;
}

function mismatchedPreview(
  graph: CanvasExecutionGraphEvaluation,
  currentPlan: PlanViewModel | null,
  signature: string | null
): boolean {
  if (!currentPlan) return false;
  if (graph.outputReview) {
    return (
      signature === null ||
      !matchesFlowPlan(
        currentPlan,
        graph.outputReview.canvasId,
        graph.selectedNodeIds,
        graph.outputReview.maxParallel
      )
    );
  }
  return (
    graph.executionStrategy?.kind === 'dbt_project_file_preview' &&
    graph.canPlanGraph &&
    !isDbtProjectFilePreviewProvenanceCurrent(
      graph.executionStrategy,
      graph.selectedNodeIds,
      currentPlan.preview?.provenance
    )
  );
}
