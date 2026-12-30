/** Owned concern: apply imperative React Flow viewport effects for the Canvas viewport. */
import {
  getNodesBounds,
  getViewportForBounds,
  useReactFlow,
  type Node,
  type ReactFlowProps,
} from '@xyflow/react';
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type RefObject,
} from 'react';

import { ComparisonExplorer, DocumentVisible } from '../../components/shell/workbenchContext';
import { MIN_CANVAS_ZOOM, outsideFrame } from './canvasViewportBounds';
import { applyCanvasViewportStyle } from './canvasViewportStyle';

type CanvasViewportPosition = Readonly<{ x: number; y: number; zoom: number }>;

export const CANVAS_FIT_VIEW_OPTIONS = { padding: 0.32, maxZoom: 0.82 } as const;

function cardsMeasured(nodes: readonly Node[]): boolean {
  return nodes.length > 0 && nodes.every(({ measured }) => measured?.width && measured.height);
}

type DocumentFrame = Readonly<{
  canvasId: string | undefined;
  viewport: CanvasViewportPosition | null;
  nodes: readonly Node[];
  viewportRef: RefObject<HTMLDivElement>;
  onViewportChange?: (position: CanvasViewportPosition) => void;
}>;

type Movement = 'automatic' | 'control' | 'manual';

/** Fit a document only once all visible cards have dimensions. Never follow an edit or manual pan. */
export function useCanvasDocumentFraming({
  canvasId,
  viewport,
  nodes: placements,
  viewportRef,
  onViewportChange,
}: DocumentFrame) {
  const { fitView } = useReactFlow();
  const nodes = useMemo(() => placements.filter((node) => !node.hidden), [placements]);
  const frame = useRef({ canvasId, fitted: false });
  const movement = useRef<Movement>('automatic');
  const fitInitial = useCallback(() => {
    if (frame.current.canvasId !== canvasId) {
      frame.current = { canvasId, fitted: false };
      movement.current = 'automatic';
    }
    if (!canvasId || viewport != null) return;
    if (frame.current.fitted || movement.current !== 'automatic') return;
    frame.current.fitted = true;
    void fitView(CANVAS_FIT_VIEW_OPTIONS);
  }, [canvasId, viewport, fitView]);
  useLayoutEffect(() => {
    if (cardsMeasured(nodes)) fitInitial();
  }, [fitInitial, nodes]);
  useRestoreVisibleCards({ canvasId, movement, viewportRef, viewport, nodes });
  return { ...canvasMovementHandlers(movement, onViewportChange), fitInitial };
}

function canvasMovementHandlers(
  movement: { current: Movement },
  onViewportChange: DocumentFrame['onViewportChange']
) {
  // React Flow reports a null event for both a control and a programmatic reveal.
  // Only an explicit control click authorizes saving the next such movement.
  const onControl = () => {
    movement.current = 'control';
  };
  const onMoveStart: NonNullable<ReactFlowProps['onMoveStart']> = (event) => {
    if (event != null) movement.current = 'manual';
  };
  const onMoveEnd: NonNullable<ReactFlowProps['onMoveEnd']> = (event, next) => {
    if (event == null && movement.current !== 'control') return;
    movement.current = 'manual';
    onViewportChange?.(next);
  };
  return { onMoveStart, onMoveEnd, onControl };
}

function hasCardArea(node: Node): boolean {
  return (
    (node.measured?.width ?? node.width ?? 0) > 0 && (node.measured?.height ?? node.height ?? 0) > 0
  );
}

function useRestoreVisibleCards({
  canvasId,
  movement,
  viewportRef,
  viewport,
  nodes,
}: Readonly<{
  canvasId: DocumentFrame['canvasId'];
  movement: RefObject<Movement>;
  viewportRef: RefObject<HTMLDivElement>;
  viewport: CanvasViewportPosition | null;
  nodes: readonly Node[];
}>) {
  const { getViewport, setViewport } = useReactFlow();
  const comparison = useContext(ComparisonExplorer);
  const visible = useRef(nodes);
  const showing = useContext(DocumentVisible);
  const enabled = showing && viewport == null && nodes.length > 0 && nodes.every(hasCardArea);
  const grouped = nodes.some((node) => node.data.groupedSources != null);
  const lastFrame = useRef<{ size: string; grouped: boolean }>();
  useLayoutEffect(() => {
    visible.current = nodes;
  }, [nodes]);
  useLayoutEffect(() => {
    lastFrame.current = undefined;
  }, [canvasId]);
  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!enabled || !element || typeof ResizeObserver === 'undefined') return;
    // Opening Properties redistributes a fixed dock. Only a change to the whole pane
    // (window or split resize) or a Source expansion can recover an automatic frame.
    const pane = element.closest('[data-canvas-inspector-dock]') ?? element;
    const recover = () => {
      if (movement.current !== 'automatic' || !hasArea(element)) return;
      const size = `${pane.clientWidth}/${pane.clientHeight}`;
      const previous = lastFrame.current;
      lastFrame.current = { size, grouped };
      if (!previous) return;
      const revealingSources = previous.grouped && !grouped;
      if (previous.size === size && !revealingSources) return;
      const current = getViewport();
      if (visible.current.some((node) => outsideFrame(node, current, element)))
        void setViewport(fitMeasuredCards(visible.current, element));
    };
    // A React layout change has already resized the DOM, but the renderer still has the old size.
    recover();
    return observePaneSize(pane, recover);
  }, [canvasId, movement, enabled, viewportRef, comparison, grouped, getViewport, setViewport]);
}

function fitMeasuredCards(nodes: readonly Node[], surface: HTMLElement) {
  const { maxZoom, padding } = CANVAS_FIT_VIEW_OPTIONS;
  return getViewportForBounds(
    getNodesBounds([...nodes]),
    surface.clientWidth,
    surface.clientHeight,
    MIN_CANVAS_ZOOM,
    maxZoom,
    padding
  );
}

// A zoom change can compact the same cards the renderer is currently measuring.
function observePaneSize(pane: Element, recover: () => void): () => void {
  let frame: number | undefined;
  const observer = new ResizeObserver(() => {
    frame ??= requestAnimationFrame(() => {
      frame = undefined;
      recover();
    });
  });
  observer.observe(pane);
  return () => {
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
}

export function hasArea(element: HTMLElement) {
  return element.clientWidth > 0 && element.clientHeight > 0;
}

type CanvasViewportReactFlowApi = Readonly<{
  setViewport: (
    viewport: CanvasViewportPosition,
    options: Readonly<{ duration: number }>
  ) => Promise<unknown>;
}>;

type CanvasViewportLifecycleArgs = Readonly<{
  viewportRef: RefObject<HTMLDivElement>;
  canvasStyle: CSSProperties;
  viewport: CanvasViewportPosition | null;
  reactFlow: CanvasViewportReactFlowApi;
}>;

export function useCanvasViewportLifecycle({
  viewportRef,
  canvasStyle,
  viewport,
  reactFlow,
}: CanvasViewportLifecycleArgs): void {
  useEffect(() => {
    if (viewportRef.current == null) {
      return;
    }

    applyCanvasViewportStyle(viewportRef.current, canvasStyle);
  }, [canvasStyle, viewportRef]);

  const setViewport = reactFlow.setViewport;
  useLayoutEffect(() => {
    if (viewport == null) {
      return;
    }

    setViewport(viewport, { duration: 0 }).catch(() => undefined);
  }, [setViewport, viewport]);
}

export type { CanvasViewportPosition, CanvasViewportReactFlowApi };
