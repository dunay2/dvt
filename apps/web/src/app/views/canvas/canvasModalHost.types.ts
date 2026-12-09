/**
 * Owned concern: define the semantic component contract for CanvasModalHost.
 */
import type { PlanViewModel } from '../../types/plans';
import type { PlanPreviewOutcome } from '../../ports/plans';
import type { PlanPreviewRepair } from '../../components/planPreview/PlanPreviewRejection';

export type CanvasPlanPreviewModalContract = Readonly<{
  open: boolean;
  plan: PlanViewModel | null;
  outcome: PlanPreviewOutcome | null;
  canStartRun: boolean;
  startRunMessage: string;
  onClose: () => void;
  onStartRun: () => void;
  repair?: PlanPreviewRepair;
}>;

export type CanvasModalHostProps = Readonly<{
  planPreview: CanvasPlanPreviewModalContract;
}>;
