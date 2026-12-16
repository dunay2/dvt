/** Owned concern: render the Canvas React Flow surface from an already-resolved viewport model.
 * @baseline GH-3629: the graph viewport frame and sibling overlays share one context boundary.
 * @decision Preserve interaction ownership and keep static appearance in its CSS Module.
 * @consequence Background menus and keyboard focus retain their boundary without JSX styling.
 * @version 1.2.0
 */
import {
  Controls,
  ReactFlow,
  MiniMap,
  type Edge,
  type MiniMapProps,
  type Node,
  type NodeTypes,
  type ReactFlowProps,
  type AriaLabelConfig,
} from '@xyflow/react';
import { spaceFlowInputCards } from './canvasFlowSourceGroups';
import { CanvasDocumentLayout } from './CanvasDocumentLayout';
import { useMemo, type DragEventHandler, type RefObject } from 'react';
import { CanvasCardDensityControl, type useCanvasCardDensity } from './CanvasCardDensity';
import { CanvasPreviewOutputChoices } from './CanvasPreviewOutputChoices';
import type { PlanRunReadinessReadModel } from './canvasPlanReadiness';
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
import { MIN_CANVAS_ZOOM, MAX_CANVAS_ZOOM } from './canvasViewportBounds';
import { CANVAS_FIT_VIEW_OPTIONS, useCanvasDocumentFraming } from './useCanvasViewportLifecycle';
import { useCanvasAlgebraicDrop } from './useCanvasAlgebraicDrop';
import styles from './CanvasViewportSurfaceView.module.css';
import interactionStyles from './canvasViewportInteraction.module.css';

const CANVAS_EDGE_TYPES = {
  dependency: CanvasDependencyEdge,
  columnLineage: CanvasColumnLineageEdge,
} as const;

type CanvasViewportSurfaceViewProps = Readonly<{
  canvasId?: string;
  density: ReturnType<typeof useCanvasCardDensity>;
  inspectOutput?: () => void;
  previewReadiness?: PlanRunReadinessReadModel;
  onFocusOutput?: (id: string) => void;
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

function resolveCanvasImpactFocus(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const input = target.closest<HTMLElement>('[data-input-id][data-source-id]');
  return (
    input?.dataset.sourceId ?? target.closest<HTMLElement>('.react-flow__node')?.dataset.id ?? null
  );
}

function resolveMiniMapNodeColor(node: { data?: unknown }): string {
  const pluginKind = (node.data as { pluginKind?: string }).pluginKind ?? 'dvt:unknown';
  return resolveNodeKindRegistration(pluginKind).minimapColor;
}

type CanvasReactFlowSurfaceProps = Omit<
  CanvasViewportSurfaceViewProps,
  | 'viewportRef'
  | 'resolvedCanvasPalette'
  | 'contextMenuLabel'
  | 'nodeHealthPopoverModel'
  | 'graphFilterController'
  | 'inspectOutput'
  | 'previewReadiness'
  | 'onFocusOutput'
> & { onCloseGraphFilter: () => void };

function CanvasViewportReactFlowSurface({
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
  density,
  copy,
}: CanvasReactFlowSurfaceProps): JSX.Element {
  const spaced = useMemo(() => spaceFlowInputCards(nodesWithImpact), [nodesWithImpact]);
  const framing = useCanvasDocumentFraming({
    canvasId,
    viewport,
    nodes: spaced,
    viewportRef: contextMenuPresenter.contextSurfaceRef,
    onViewportChange,
  });
  const columnPorts = useMeasuredColumnEdges(edges, density.compact);
  const algebraicDrop = useCanvasAlgebraicDrop(spaced, canEditEdges, canvasId);
  const dragFrames = useCanvasViewportDragFrames(canvasId, algebraicDrop.nodes, onNodesChange);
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
        onImpactFocusNodeChange?.(resolveCanvasImpactFocus(event.target));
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
          onMoveStart={framing.onMoveStart}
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
          minZoom={MIN_CANVAS_ZOOM}
          maxZoom={MAX_CANVAS_ZOOM}
          defaultViewport={viewport ?? undefined}
          onMove={(_event, nextViewport) => density.onZoom(nextViewport.zoom)}
          onMoveEnd={framing.onMoveEnd}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onEdgeContextMenu={handleEdgeContextMenu}
          className={`${styles.flow} ${interactionStyles.surface}`}
          ariaLabelConfig={buildCanvasReactFlowAriaLabelConfig(copy)}
        >
          <CanvasDocumentLayout
            key={canvasId}
            nodes={dragFrames.nodes}
            fitInitial={framing.fitInitial}
          />
          <Controls
            {...interaction.controls}
            onZoomIn={framing.onControl}
            onZoomOut={framing.onControl}
            onFitView={framing.onControl}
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
  previewReadiness,
  onFocusOutput,
  copy,
  density,
  ...reactFlowSurfaceProps
}: CanvasViewportSurfaceViewProps): JSX.Element {
  const overview = density.compact;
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
        <CanvasPreviewOutputChoices
          cardControl={<CanvasCardDensityControl density={density} copy={copy} />}
          readiness={previewReadiness}
          canSelect={reactFlowSurfaceProps.canSelectNodes}
          onFocusOutput={onFocusOutput}
          copy={copy}
        >
          <CanvasViewportReactFlowSurface
            {...reactFlowSurfaceProps}
            contextMenuPresenter={contextMenuPresenter}
            contextSurfaceLabel={contextSurfaceLabel}
            onCloseNodeHealthPopover={onCloseNodeHealthPopover}
            onCloseGraphFilter={() => graphFilterController.setOpen(false)}
            density={density}
            graphSearchController={graphSearchController}
            copy={copy}
          />
          <CanvasGraphSearchControl binding={graphSearchController} copy={copy} />
          <CanvasGraphFilterControl binding={graphFilterController} copy={copy} />
        </CanvasPreviewOutputChoices>
        {overview && inspectOutput != null ? (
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
