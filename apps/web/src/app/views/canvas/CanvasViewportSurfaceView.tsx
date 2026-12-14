/** Owned concern: render the Canvas React Flow surface from an already-resolved viewport model.
 * @baseline GH-3629: the graph viewport frame and sibling overlays share one context boundary.
 * @decision Preserve interaction ownership and keep static appearance in its CSS Module.
 * @consequence Background menus and keyboard focus retain their boundary without JSX styling.
 * @version 1.2.0
 */
import {
  Controls,
  useReactFlow,
  useStore,
  useNodesInitialized,
  ReactFlow,
  MiniMap,
  type Edge,
  type MiniMapProps,
  type Node,
  type NodeTypes,
  type ReactFlowProps,
  type AriaLabelConfig,
} from '@xyflow/react';
import { ComparisonExplorer } from '../../components/shell/workbenchContext';
import {
  useState,
  useContext,
  useEffect,
  type DragEventHandler,
  type ReactNode,
  type RefObject,
} from 'react';
import { Button } from '../../components/ui/button';

import {
  activateFocusedCanvasNodeFromKeyboard,
  canvasViewportScopeProps,
  useCanvasBackgroundAddMenuGesture,
  resolveCanvasViewportInteraction,
} from './canvasViewportInteraction';
import { GraphNodeHealthPopoverView } from '../../plugins/graph/GraphNodeHealthPopoverView';
import type { GraphNodeOperationalDetail } from '../../plugins/graph/graphNodeCardStrategyContracts';
import { resolveNodeKindRegistration } from '../../plugins/nodeTypeRegistry';
import type { CanvasHexColor } from './canvasPalette';
import {
  CanvasMeasuredColumnPorts,
  useMeasuredColumnEdges,
} from '../../components/canvas/canvasMeasuredColumnPorts';
import { CanvasContextMenuView } from './CanvasContextMenuView';
import { CanvasGraphFilterControl } from './CanvasGraphFilterControl';
import { CanvasGraphSearchControl } from './CanvasGraphSearchControl';
import type { CanvasViewCopy } from './canvasCopy.types';
import type { CanvasContextMenuPresenter } from './useCanvasContextMenuPresenter';
import type { CanvasGraphSearchViewportBinding } from './canvasGraphSearchControl.binding';
import type { CanvasGraphFilterControlBinding } from './canvasGraphFilterControl.binding';
import { CanvasColumnLineageEdge } from './CanvasColumnLineageEdge';
import { CanvasDependencyEdge } from './CanvasDependencyEdge';
import { useCanvasViewportDragFrames } from './useCanvasViewportDragFrames';
import { CANVAS_FIT_VIEW_OPTIONS, useCanvasDocumentFraming } from './useCanvasViewportLifecycle';
import { useCanvasAlgebraicDrop } from './useCanvasAlgebraicDrop';
import styles from './CanvasViewportSurfaceView.module.css';
import interactionStyles from './canvasViewportInteraction.module.css';

const overviewZoom = 0.7;
const CANVAS_EDGE_TYPES = {
  dependency: CanvasDependencyEdge,
  columnLineage: CanvasColumnLineageEdge,
} as const;

type CanvasViewportSurfaceViewProps = Readonly<{
  canvasId?: string;
  inspectOutput?: () => void;
  previewChoices?: ReactNode;
  viewportRef: RefObject<HTMLDivElement>;
  resolvedCanvasPalette: CanvasHexColor;
  canEditEdges: boolean;
  canDeleteWithKeyboard: boolean;
  canMoveNodes: boolean;
  canSelectNodes: boolean;
  nodesWithImpact: Node[];
  edges: Edge[];
  nodeTypes: NodeTypes;
  gridSize: number;
  canvasSnapToGrid: boolean;
  viewport: { x: number; y: number; zoom: number } | null;
  onNodesChange: NonNullable<ReactFlowProps<Node, Edge>['onNodesChange']>;
  onEdgesChange: NonNullable<ReactFlowProps<Node, Edge>['onEdgesChange']>;
  onConnect?: NonNullable<ReactFlowProps<Node, Edge>['onConnect']>;
  onReconnect?: NonNullable<ReactFlowProps<Node, Edge>['onReconnect']>;
  onViewportChange: (viewport: { x: number; y: number; zoom: number }) => void;
  onNodeDragStop: NonNullable<ReactFlowProps<Node, Edge>['onNodeDragStop']>;
  onDrop: DragEventHandler<HTMLDivElement>;
  onDragOver: DragEventHandler<HTMLDivElement>;
  contextMenuPresenter: CanvasContextMenuPresenter;
  contextSurfaceLabel: string;
  contextMenuLabel: string;
  nodeHealthPopoverModel: {
    nodeId: string;
    detail: GraphNodeOperationalDetail;
    position: { x: number; y: number };
  } | null;
  onCloseNodeHealthPopover: (restoreTriggerFocus?: boolean) => void;
  onImpactFocusNodeChange?: (nodeId: string | null) => void;
  onMiniMapNodeClick: NonNullable<MiniMapProps<Node>['onNodeClick']>;
  graphSearchController: CanvasGraphSearchViewportBinding;
  graphFilterController: CanvasGraphFilterControlBinding;
  copy: CanvasViewCopy;
}>;

export function buildCanvasReactFlowAriaLabelConfig(
  copy: CanvasViewCopy
): Partial<AriaLabelConfig> {
  return {
    'node.a11yDescription.default': copy.reactFlowNodeDescription,
    'node.a11yDescription.keyboardDisabled': copy.reactFlowNodeKeyboardDisabledDescription,
    'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) =>
      copy.reactFlowNodeMovedTemplate
        .replace('{direction}', direction)
        .replace('{x}', String(x))
        .replace('{y}', String(y)),
    'edge.a11yDescription.default': copy.reactFlowEdgeDescription,
    'controls.ariaLabel': copy.reactFlowControlsLabel,
    'controls.zoomIn.ariaLabel': copy.reactFlowZoomInLabel,
    'controls.zoomOut.ariaLabel': copy.reactFlowZoomOutLabel,
    'controls.fitView.ariaLabel': copy.reactFlowFitViewLabel,
    'controls.interactive.ariaLabel': copy.reactFlowInteractiveLabel,
    'minimap.ariaLabel': copy.reactFlowMinimapLabel,
    'handle.ariaLabel': copy.reactFlowHandleLabel,
  };
}

function resolveMiniMapNodeColor(node: { data?: unknown }): string {
  const pluginKind = (node.data as { pluginKind?: string }).pluginKind ?? 'dvt:unknown';
  return resolveNodeKindRegistration(pluginKind).minimapColor;
}

type CanvasReactFlowSurfaceProps = Omit<
  CanvasViewportSurfaceViewProps,
  | 'resolvedCanvasPalette'
  | 'contextMenuLabel'
  | 'nodeHealthPopoverModel'
  | 'graphFilterController'
  | 'inspectOutput'
  | 'previewChoices'
> & { onCloseGraphFilter: () => void; onOverviewChange: (overview: boolean) => void };

/** Follow measured pane geometry until the user positions the graph. */
function FitComparison({ manual }: Readonly<{ manual: RefObject<boolean> }>) {
  const flow = useReactFlow();
  const measured = useNodesInitialized();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  useEffect(() => {
    if (!measured || !width || !height) return;
    if (manual.current) return;
    void flow.fitView(CANVAS_FIT_VIEW_OPTIONS);
  }, [flow, measured, width, height, manual]);
  return null;
}

function CanvasViewportReactFlowSurface({
  viewportRef,
  canvasId,
  canEditEdges,
  canDeleteWithKeyboard,
  canMoveNodes,
  canSelectNodes,
  nodesWithImpact,
  edges,
  nodeTypes,
  gridSize,
  canvasSnapToGrid,
  viewport,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onReconnect,
  onViewportChange,
  onNodeDragStop,
  onDrop,
  onDragOver,
  contextMenuPresenter,
  contextSurfaceLabel,
  onCloseNodeHealthPopover,
  onImpactFocusNodeChange,
  onMiniMapNodeClick,
  graphSearchController,
  onCloseGraphFilter,
  onOverviewChange,
  copy,
}: CanvasReactFlowSurfaceProps): JSX.Element {
  const comparison = useContext(ComparisonExplorer);
  const manual = useCanvasDocumentFraming(canvasId, viewport, nodesWithImpact, viewportRef);
  const markManual = () => {
    manual.current = true;
  };
  const trackMovement: NonNullable<ReactFlowProps['onMoveStart']> = (event) => {
    if (event != null) markManual();
  };
  const columnPorts = useMeasuredColumnEdges(edges);
  const algebraicDrop = useCanvasAlgebraicDrop(nodesWithImpact, canEditEdges);
  const dragFrames = useCanvasViewportDragFrames(algebraicDrop.nodes, onNodesChange);
  const interaction = resolveCanvasViewportInteraction(canDeleteWithKeyboard);
  const backgroundAdd = useCanvasBackgroundAddMenuGesture();
  const handlePaneClick: NonNullable<ReactFlowProps<Node, Edge>['onPaneClick']> =
    function handlePaneClickHandler(event) {
      onCloseGraphFilter();
      onCloseNodeHealthPopover();
      onImpactFocusNodeChange?.(null);
      contextMenuPresenter.handlePaneClick(event);
    };
  const handleNodeDragStart = () => {
    contextMenuPresenter.closeContextMenu();
    onCloseNodeHealthPopover();
  };
  const handleNodeDrag: NonNullable<ReactFlowProps<Node, Edge>['onNodeDrag']> =
    function handleNodeDragHandler(_event, node, nodes) {
      algebraicDrop.handleNodeDrag(node, nodes);
    };
  const handleNodeDragStop: NonNullable<ReactFlowProps<Node, Edge>['onNodeDragStop']> =
    function handleNodeDragStopHandler(event, node, nodes) {
      algebraicDrop.handleNodeDragStop(node, nodes);
      onNodeDragStop(event, node, nodes);
    };
  const handleEdgeContextMenu: NonNullable<ReactFlowProps<Node, Edge>['onEdgeContextMenu']> =
    function handleEdgeContextMenuHandler(event, edge) {
      onCloseNodeHealthPopover();
      contextMenuPresenter.handleEdgeContextMenu(event, edge);
    };

  return (
    <div
      {...canvasViewportScopeProps}
      {...backgroundAdd.pointerHandlers}
      ref={contextMenuPresenter.contextSurfaceRef}
      data-slot="canvas-viewport-context-surface"
      role="region"
      aria-label={contextSurfaceLabel}
      tabIndex={0}
      className={styles.contextSurface}
      onDoubleClick={function onDoubleClickHandler(event) {
        if (backgroundAdd.resolveRequest(event) != null)
          contextMenuPresenter.handleViewportDoubleClick(event);
      }}
      onFocusCapture={function onFocusCaptureHandler(event) {
        onImpactFocusNodeChange?.(
          event.target instanceof Element
            ? (event.target.closest<HTMLElement>('.react-flow__node')?.dataset.id ?? null)
            : null
        );
      }}
      onKeyDownCapture={function onKeyDownCaptureHandler(event) {
        activateFocusedCanvasNodeFromKeyboard(event);
      }}
      onKeyDown={function onKeyDownHandler(event) {
        if (event.defaultPrevented) {
          return;
        }
        graphSearchController.onViewportKeyDown(event);
        if (!event.defaultPrevented) {
          contextMenuPresenter.handleViewportContextMenuKeyDown(event);
        }
      }}
    >
      <CanvasMeasuredColumnPorts.Provider value={columnPorts.onColumnLayout}>
        <ReactFlow
          {...interaction.flow}
          onMoveStart={trackMovement}
          nodes={dragFrames.nodes}
          edges={columnPorts.edges}
          onNodesChange={canMoveNodes ? dragFrames.onNodesChange : undefined}
          onEdgesChange={canEditEdges ? onEdgesChange : undefined}
          onConnect={canEditEdges ? onConnect : undefined}
          onReconnect={canEditEdges ? onReconnect : undefined}
          onPaneClick={handlePaneClick}
          onNodeDragStart={handleNodeDragStart}
          onNodeDrag={handleNodeDrag}
          onNodeDragStop={handleNodeDragStop}
          nodeTypes={nodeTypes}
          edgeTypes={CANVAS_EDGE_TYPES}
          nodesDraggable={canMoveNodes}
          nodesConnectable={canEditEdges}
          snapToGrid={canvasSnapToGrid}
          snapGrid={[gridSize, gridSize]}
          nodesFocusable={canSelectNodes}
          edgesFocusable={canEditEdges}
          edgesReconnectable={canEditEdges}
          elementsSelectable={canSelectNodes}
          disableKeyboardA11y={!canSelectNodes}
          fitView={viewport == null}
          fitViewOptions={CANVAS_FIT_VIEW_OPTIONS}
          minZoom={0.35}
          defaultViewport={viewport ?? undefined}
          onMove={(_event, nextViewport) => onOverviewChange(nextViewport.zoom < overviewZoom)}
          onMoveEnd={function onMoveEndHandler(event, nextViewport) {
            if (event != null) {
              onViewportChange(nextViewport);
            }
          }}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onEdgeContextMenu={handleEdgeContextMenu}
          className={`${styles.flow} ${interactionStyles.surface}`}
          ariaLabelConfig={buildCanvasReactFlowAriaLabelConfig(copy)}
        >
          {comparison && viewport == null && <FitComparison manual={manual} />}
          <Controls
            {...interaction.controls}
            onZoomIn={markManual}
            onZoomOut={markManual}
            onFitView={markManual}
            fitViewOptions={CANVAS_FIT_VIEW_OPTIONS}
          />
          <MiniMap
            pannable
            zoomable
            onNodeClick={onMiniMapNodeClick}
            className={styles.minimap}
            maskColor="var(--canvas-minimap-mask)"
            maskStrokeColor="var(--canvas-minimap-mask-stroke)"
            maskStrokeWidth={3}
            nodeColor={resolveMiniMapNodeColor}
            nodeBorderRadius={4}
          />
        </ReactFlow>
      </CanvasMeasuredColumnPorts.Provider>
    </div>
  );
}

export function CanvasViewportSurfaceView({
  viewportRef,
  resolvedCanvasPalette,
  contextSurfaceLabel,
  contextMenuLabel,
  contextMenuPresenter,
  nodeHealthPopoverModel,
  onCloseNodeHealthPopover,
  graphSearchController,
  graphFilterController,
  inspectOutput,
  previewChoices,
  copy,
  ...reactFlowSurfaceProps
}: CanvasViewportSurfaceViewProps): JSX.Element {
  const [overview, setOverview] = useState(
    (reactFlowSurfaceProps.viewport?.zoom ?? 1) < overviewZoom
  );
  return (
    <CanvasContextMenuView
      ariaLabel={contextMenuLabel}
      model={contextMenuPresenter.model}
      keyboardMenuOpen={contextMenuPresenter.keyboardMenuOpen}
      menuRef={contextMenuPresenter.menuRef}
      onClose={() => contextMenuPresenter.closeContextMenu({ preserveCatalog: true })}
      onCatalogClose={contextMenuPresenter.closeContextMenu}
      onCanvasAction={contextMenuPresenter.handleCanvasAction}
      onCreateNodeAction={contextMenuPresenter.handleCreateNodeAction}
      onEdgeAction={contextMenuPresenter.handleEdgeAction}
    >
      <div
        ref={viewportRef}
        data-testid="canvas-viewport"
        data-canvas-palette={resolvedCanvasPalette}
        data-overview={overview || undefined}
        className={styles.viewport}
        onContextMenuCapture={contextMenuPresenter.handleViewportContextMenu}
      >
        <CanvasViewportReactFlowSurface
          {...reactFlowSurfaceProps}
          viewportRef={viewportRef}
          contextMenuPresenter={contextMenuPresenter}
          contextSurfaceLabel={contextSurfaceLabel}
          onCloseNodeHealthPopover={onCloseNodeHealthPopover}
          onCloseGraphFilter={() => graphFilterController.setOpen(false)}
          onOverviewChange={setOverview}
          graphSearchController={graphSearchController}
          copy={copy}
        />
        <CanvasGraphSearchControl binding={graphSearchController} copy={copy} />
        <CanvasGraphFilterControl binding={graphFilterController} copy={copy} />
        {previewChoices}
        {overview && inspectOutput != null && previewChoices == null ? (
          <Button
            type="button"
            className={styles.overviewOutput}
            size="sm"
            variant="outline"
            onClick={inspectOutput}
          >
            {copy.canvasOverviewInspectOutput}
          </Button>
        ) : null}
        {nodeHealthPopoverModel == null ? null : (
          <GraphNodeHealthPopoverView
            detail={nodeHealthPopoverModel.detail}
            position={nodeHealthPopoverModel.position}
            onClose={() => onCloseNodeHealthPopover(true)}
          />
        )}
      </div>
    </CanvasContextMenuView>
  );
}

export type { CanvasViewportSurfaceViewProps };
