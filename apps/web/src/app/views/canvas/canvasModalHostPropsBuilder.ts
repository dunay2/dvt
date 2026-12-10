/**
 * Owned concern: adapt route-controller state into the semantic CanvasModalHost contract.
 */
import { DVT_REJECTIONS } from '@dvt/contracts';
import { canvasViewCopy } from './copy';
import type { useCanvasController } from './useCanvasController';
import type { CanvasModalHostProps } from './canvasModalHost.types';
import { focusAfterCanvasNavigation } from './useCanvasWorkbenchFocus';

type CanvasController = ReturnType<typeof useCanvasController>;

type CanvasModalHostBuilderSource = Readonly<
  Pick<
    CanvasController,
    | 'planModalOpen'
    | 'setPlanModalOpen'
    | 'currentPlan'
    | 'latestPreviewOutcome'
    | 'canStartRun'
    | 'planRunReadiness'
    | 'runSubmission'
    | 'handleStartRun'
    | 'handleInspectNode'
    | 'inspectorGraphNodes'
  >
>;

function materializationRepair(controller: CanvasModalHostBuilderSource) {
  const outcome = controller.latestPreviewOutcome;
  if (outcome?.kind !== 'selection-rejected') return undefined;
  if (outcome.rejection.cause !== DVT_REJECTIONS.runDispositionUnsupported.cause) return undefined;
  const nodeId = outcome.affectedModel?.nodeId;
  if (!controller.inspectorGraphNodes.some((node) => node.id === nodeId)) return undefined;
  return {
    label: canvasViewCopy.planPreviewReviewMaterialization,
    open: () => {
      if (nodeId == null || !controller.handleInspectNode(nodeId, 'general')) return;
      focusAfterCanvasNavigation(
        `[data-slot="canvas-node-workbench-overlay"] [data-model-id="${CSS.escape(nodeId)}"] [name="dvt-transform-materialization"]`
      );
    },
  };
}

export function buildCanvasModalHostProps(
  controller: CanvasModalHostBuilderSource
): CanvasModalHostProps {
  return {
    planPreview: {
      open: controller.planModalOpen,
      plan: controller.currentPlan,
      outcome: controller.latestPreviewOutcome,
      canStartRun: controller.canStartRun,
      startRunMessage: controller.planRunReadiness.summary,
      runSubmission: controller.runSubmission,
      repair: materializationRepair(controller),
      onClose: () => controller.setPlanModalOpen(false),
      onStartRun: () => {
        void controller.handleStartRun();
      },
    },
  };
}
