/** Resolve the card to reveal from the owning document, independently of the run selection. */
import type { CanvasShellLayout, CanvasShellPanels } from './canvasShell.types';
import type { CameraFrame } from './canvasViewportBounds';

type DocumentLayout = Pick<
  CanvasShellLayout,
  'inspectorPanelVisible' | 'centerSurfaceVisible' | 'modelWorkspace'
>;
type Inspection = Pick<CanvasShellPanels, 'inspectorTarget' | 'inspectorPreferredTabRequestId'>;

export function resolveFlowFrameTarget(
  layout: DocumentLayout,
  { inspectorTarget, inspectorPreferredTabRequestId: request }: Inspection,
  externalSurfaceActive: boolean
): CameraFrame['inspection'] {
  if (layout.inspectorPanelVisible && inspectorTarget?.kind === 'canonical-node') {
    return { id: inspectorTarget.placementId ?? inspectorTarget.nodeId, request };
  }
  if (externalSurfaceActive || layout.centerSurfaceVisible !== false) return undefined;
  const id = layout.modelWorkspace?.currentId;
  return id == null ? undefined : { id, request };
}
