/** Shared graph chrome. Each document owns its projection, camera and supported gestures. */
import {
  Controls,
  ReactFlow,
  type AriaLabelConfig,
  type Edge,
  type Node,
  type ReactFlowProps,
} from '@xyflow/react';
import type { CanvasViewCopy } from './canvasCopy.types';
import { resolveCanvasViewportInteraction } from './canvasViewportInteraction';
import { MIN_CANVAS_ZOOM, MAX_CANVAS_ZOOM } from './canvasViewportBounds';
import { CANVAS_FIT_VIEW_OPTIONS } from './useCanvasViewportLifecycle';
import styles from './CanvasViewportSurfaceView.module.css';
import interactionStyles from './canvasViewportInteraction.module.css';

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

type GraphSurfaceProps = Readonly<
  ReactFlowProps<Node, Edge> & {
    copy: CanvasViewCopy;
    canMoveNodes?: boolean;
    canEditEdges?: boolean;
    canSelectNodes?: boolean;
    canDeleteWithKeyboard?: boolean;
    onControl?: () => void;
  }
>;

export function CanvasGraphSurface({
  copy,
  canMoveNodes = false,
  canEditEdges = false,
  canSelectNodes = false,
  canDeleteWithKeyboard = false,
  onControl,
  children,
  ...props
}: GraphSurfaceProps): JSX.Element {
  const interaction = resolveCanvasViewportInteraction(canDeleteWithKeyboard);
  return (
    <ReactFlow
      {...props}
      {...interaction.flow}
      nodesDraggable={canMoveNodes}
      nodesConnectable={canEditEdges}
      nodesFocusable={canSelectNodes}
      edgesFocusable={canEditEdges}
      edgesReconnectable={canEditEdges}
      elementsSelectable={canSelectNodes}
      disableKeyboardA11y={!canSelectNodes}
      fitView={props.defaultViewport == null}
      fitViewOptions={CANVAS_FIT_VIEW_OPTIONS}
      minZoom={MIN_CANVAS_ZOOM}
      maxZoom={MAX_CANVAS_ZOOM}
      className={`${styles.flow} ${interactionStyles.surface}`}
      ariaLabelConfig={buildCanvasReactFlowAriaLabelConfig(copy)}
    >
      <Controls
        {...interaction.controls}
        onZoomIn={onControl}
        onZoomOut={onControl}
        onFitView={onControl}
        fitViewOptions={CANVAS_FIT_VIEW_OPTIONS}
      />
      {children}
    </ReactFlow>
  );
}
