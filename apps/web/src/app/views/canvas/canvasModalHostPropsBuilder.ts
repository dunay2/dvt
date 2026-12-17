/**
 * Owned concern: adapt route-controller state into the semantic CanvasModalHost contract.
 */
import { DVT_REJECTIONS } from '@dvt/contracts';
import { flushSync } from 'react-dom';
import { canvasViewCopy } from './copy';
import type { useCanvasController } from './useCanvasController';
import type { UseCanvasExecutionActionsResult } from './canvasExecutionActions.types';
import type { CanvasModalHostProps, CanvasPlanPreviewModalContract } from './canvasModalHost.types';
import { useCanvasWorkspaceMenuContributionStore } from './canvasWorkspaceMenuContributionStore';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';

type CanvasController = ReturnType<typeof useCanvasController>;

type PreviewSource = Pick<
  UseCanvasExecutionActionsResult,
  | 'planModalOpen'
  | 'setPlanModalOpen'
  | 'latestPreviewOutcome'
  | 'canStartRun'
  | 'planRunReadiness'
  | 'runSubmission'
  | 'handleStartRun'
>;

type CanvasModalHostBuilderSource = Readonly<
  PreviewSource &
    Pick<
      CanvasController,
      'activeCanvasId' | 'currentPlan' | 'handleInspectNode' | 'inspectorGraphNodes'
    >
>;

export function openMaterializationProperties(
  controller: CanvasModalHostBuilderSource,
  nodeId: string
): void {
  // Commit the tab change and Properties together before moving focus out of the notice.
  const opened = flushSync(() => {
    if (!controller.handleInspectNode(nodeId, 'general')) return false;
    const { modelBrowser } = useCanvasWorkspaceMenuContributionStore.getState();
    if (modelBrowser?.canvasId === controller.activeCanvasId) modelBrowser.onCanvas();
    return true;
  });
  if (!opened) return;
  const model = `[data-slot="canvas-node-workbench-overlay"] [data-model-id="${CSS.escape(nodeId)}"]`;
  focusAfterCanvasNavigation(
    `${model} [name="dvt-transform-materialization"]`,
    `${model} [name^="dvt-transform-"][aria-invalid="true"]`
  );
}

function materializationRepair(controller: CanvasModalHostBuilderSource) {
  const outcome = controller.latestPreviewOutcome;
  if (outcome?.kind !== 'selection-rejected') return undefined;
  if (outcome.rejection.cause !== DVT_REJECTIONS.runDispositionUnsupported.cause) return undefined;
  const nodeId = outcome.affectedModel?.nodeId;
  if (nodeId == null || !controller.inspectorGraphNodes.some((node) => node.id === nodeId))
    return undefined;
  return {
    label: canvasViewCopy.planPreviewReviewMaterialization,
    open: () => openMaterializationProperties(controller, nodeId),
  };
}

export function buildCanvasPlanPreview(
  execution: PreviewSource,
  plan: CanvasPlanPreviewModalContract['plan']
): CanvasPlanPreviewModalContract {
  return {
    open: execution.planModalOpen,
    plan,
    outcome: execution.latestPreviewOutcome,
    canStartRun: execution.canStartRun,
    startRunMessage: execution.planRunReadiness.summary,
    runSubmission: execution.runSubmission,
    onClose: () => execution.setPlanModalOpen(false),
    onStartRun: () => {
      void execution.handleStartRun();
    },
  };
}

export function buildCanvasModalHostProps(
  controller: CanvasModalHostBuilderSource
): CanvasModalHostProps {
  return {
    planPreview: {
      ...buildCanvasPlanPreview(controller, controller.currentPlan),
      repair: materializationRepair(controller),
    },
  };
}
