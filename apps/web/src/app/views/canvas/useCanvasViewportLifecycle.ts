/** Owned concern: apply imperative React Flow viewport effects for the Canvas viewport. */
import { useReactFlow, type Node, type ReactFlowProps } from '@xyflow/react';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type RefObject,
} from 'react';

import { outsideFrame } from './canvasViewportBounds';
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
  onViewportChange: (position: CanvasViewportPosition) => void;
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
  useLayoutEffect(() => {
    if (frame.current.canvasId !== canvasId) {
      frame.current = { canvasId, fitted: false };
      movement.current = 'automatic';
    }
    if (!canvasId || viewport != null) return;
    if (frame.current.fitted || movement.current !== 'automatic') return;
    if (!cardsMeasured(nodes)) return;
    frame.current.fitted = true;
    void fitView(CANVAS_FIT_VIEW_OPTIONS);
  }, [canvasId, viewport, nodes, fitView]);
  useRestoreVisibleCards({ movement, viewportRef, viewport, nodes, fitView });
  return canvasMovementHandlers(movement, onViewportChange);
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
    onViewportChange(next);
  };
  return { onMoveStart, onMoveEnd, onControl };
}

function useRestoreVisibleCards({
  movement,
  viewportRef,
  viewport,
  nodes,
  fitView,
}: Readonly<{
  movement: RefObject<Movement>;
  viewportRef: RefObject<HTMLDivElement>;
  viewport: CanvasViewportPosition | null;
  nodes: readonly Node[];
  fitView: ReturnType<typeof useReactFlow>['fitView'];
}>) {
  const { getViewport } = useReactFlow();
  const lastFrame = useRef<{ size: string; grouped: boolean }>();
  useEffect(() => {
    const element = viewportRef.current;
    if (viewport || !element || !cardsMeasured(nodes)) return;
    // Opening Properties redistributes a fixed dock. Only a change to the whole pane
    // (window or split resize) or a Source expansion can recover an automatic frame.
    const pane = element.closest('[data-canvas-inspector-dock]') ?? element;
    const recover = () => {
      if (movement.current !== 'automatic' || !hasArea(element)) return;
      const size = `${pane.clientWidth}/${pane.clientHeight}`;
      const grouped = nodes.some((node) => node.data.groupedSources != null);
      const previous = lastFrame.current;
      lastFrame.current = { size, grouped };
      if (!previous) return;
      const revealingSources = previous.grouped && !grouped;
      if (previous.size === size && !revealingSources) return;
      const current = getViewport();
      if (nodes.some((node) => outsideFrame(node, current, element)))
        void fitView(CANVAS_FIT_VIEW_OPTIONS);
    };
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(recover);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [movement, viewport, viewportRef, fitView, nodes, getViewport]);
}
function hasArea(element: HTMLElement) {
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
