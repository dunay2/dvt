/** Project a confirmed Flow into the editor and into an isolated inspection. */
import { Position, MarkerType, type Node, type Edge, type Viewport } from '@xyflow/react';
import type { FlowLayout, WorkspaceGraphAuthoringCanvasWorkspace as Flow } from '@dvt/contracts';

import type { useCanvasCardDensity } from '../CanvasCardDensity';
import type {
  CanvasShellGraph,
  CanvasShellGraphCommands,
  CanvasShellChromeState,
  CanvasShellChromeCommands,
  CanvasShellPanels,
} from '../canvasShell.types';

export type ViewOwner = Readonly<{
  panels: Pick<CanvasShellPanels, 'activeCanvasId' | 'activeCanvas'>;
  graph: Pick<
    CanvasShellGraph,
    'canvasPalette' | 'canvasGridColor' | 'gridSize' | 'canvasGridVisible' | 'canvasSnapToGrid'
  >;
  graphCommands: Pick<CanvasShellGraphCommands, 'onViewportChange'>;
  chromeState: Pick<CanvasShellChromeState, 'impactOverlayEnabled' | 'columnLevelLineageEnabled'>;
  chromeCommands: Pick<
    CanvasShellChromeCommands,
    | 'onToggleImpact'
    | 'onToggleColumns'
    | 'onToggleGridVisible'
    | 'onToggleSnapToGrid'
    | 'onCanvasPaletteChange'
    | 'onGridColorChange'
    | 'onGridSizeChange'
  >;
}>;

type Density = ReturnType<typeof useCanvasCardDensity>;
function viewSettings({ graph, chromeState }: ViewOwner): FlowLayout['settings'] {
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

export function captureLayout(owner: ViewOwner, density: Density, viewport: Viewport): FlowLayout {
  return {
    viewport,
    compact: density.compact,
    files: density.fileSources,
    settings: viewSettings(owner),
  };
}

function applyLayers(owner: ViewOwner, next: FlowLayout['settings']): void {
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

export function applyLayout(owner: ViewOwner, density: Density, view: FlowLayout) {
  applyLayers(owner, view.settings);
  density.restore(view.compact, view.files, view.viewport.zoom);
  owner.graphCommands.onViewportChange(view.viewport);
}

export function previewGraph(flow: Flow): { nodes: Node[]; edges: Edge[] } {
  const visible = new Set(flow.nodeIds);
  const nodes = flow.nodes
    .filter((node) => visible.has(node.id))
    .map((node) => ({
      id: node.id,
      data: { label: node.name },
      position: flow.nodePositions[node.id]!,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
    }));
  const edges = flow.edges
    .filter((edge) => visible.has(edge.sourceId) && visible.has(edge.targetId))
    .map((edge) => ({
      id: edge.id,
      source: edge.sourceId,
      target: edge.targetId,
      markerEnd: { type: MarkerType.ArrowClosed },
    }));
  return { nodes, edges };
}
