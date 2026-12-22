/** Translate between the Flow document and existing layout commands. */
import type { Viewport } from '@xyflow/react';
import type { FlowPresentation, FlowView } from '@dvt/contracts';
import type { ViewOwner } from './FlowViewProject';
import type { useCanvasCardDensity } from '../CanvasCardDensity';
import { restorePositions } from './flowView';

type Density = ReturnType<typeof useCanvasCardDensity>;
function viewSettings({ graph, chromeState }: ViewOwner): FlowPresentation['settings'] {
  return {
    palette: graph.canvasPalette,
    gridColor: graph.canvasGridColor,
    gridSize: graph.gridSize,
    gridVisible: graph.canvasGridVisible,
    snap: graph.canvasSnapToGrid,
    impact: chromeState.impactOverlayEnabled,
    columns: chromeState.columnLevelLineageEnabled,
  };
}

export function captureView(
  owner: ViewOwner,
  density: Density,
  viewport: Viewport
): FlowPresentation {
  const canvasId = owner.panels.activeCanvasId;
  if (!canvasId) throw new Error('No current Flow');
  return {
    canvasId,
    viewport,
    compact: density.compact,
    files: density.fileSources,
    settings: viewSettings(owner),
  };
}

function applyLayers(owner: ViewOwner, next: FlowPresentation['settings']): void {
  const current = viewSettings(owner);
  const actions = owner.chromeCommands;
  if (next.impact !== current.impact) actions.onToggleImpact();
  if (next.columns !== current.columns) actions.onToggleColumns();
  if (next.gridVisible !== current.gridVisible) actions.onToggleGridVisible();
  if (next.snap !== current.snap) actions.onToggleSnapToGrid();
  if (next.palette !== current.palette) actions.onCanvasPaletteChange(next.palette);
  if (next.gridColor !== current.gridColor) actions.onGridColorChange(next.gridColor);
  if (next.gridSize !== current.gridSize) actions.onGridSizeChange(next.gridSize);
}

export function applyView(
  owner: ViewOwner,
  density: Density,
  view: FlowView,
  setViewport: (camera: Viewport) => unknown
) {
  if (view.canvasId !== owner.panels.activeCanvasId) throw new Error('Wrong Flow');
  const changes = restorePositions(view, owner.graph.nodesWithImpact);
  if (changes.length) owner.graphCommands.onNodesChange(changes);
  applyLayers(owner, view.settings);
  density.restore(view.compact, view.files, view.viewport.zoom);
  owner.graphCommands.onViewportChange(view.viewport);
  void setViewport(view.viewport);
}
