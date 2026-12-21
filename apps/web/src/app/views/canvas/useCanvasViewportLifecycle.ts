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
import { WorkbenchDocumentVisibility } from '../../components/workbench/WorkbenchDocumentVisibility';
import {
  MIN_CANVAS_ZOOM,
  outsideFrame,
  hasCardArea,
  isCardOnScreen,
  revealCanvasCard,
} from './canvasViewportBounds';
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
  inspection?: Readonly<{ id: string; request: number }>;
  onViewportChange?: (position: CanvasViewportPosition) => void;
}>;

type Movement = 'automatic' | 'control' | 'manual';

/** Fit a document only once all visible cards have dimensions. Never follow an edit or manual pan. */
export function useCanvasDocumentFraming({
  canvasId,
  viewport,
  nodes: placements,
  inspection,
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
  useRestoreVisibleCards({ canvasId, movement, viewportRef, viewport, nodes, inspection });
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

type CameraFrame = Readonly<{
  width: number;
  height: number;
  grouped: boolean;
  inspection?: DocumentFrame['inspection'];
  anchor: CanvasViewportPosition;
}>;

function useSavedCamera(canvasId: DocumentFrame['canvasId'], viewport: DocumentFrame['viewport']) {
  const reactFlow = useReactFlow();
  const setViewport = reactFlow.setViewport;
  const x = viewport?.x;
  const y = viewport?.y;
  const zoom = viewport?.zoom;
  const saved = useMemo(() => {
    if (x == null || y == null || zoom == null) return null;
    return { x, y, zoom };
  }, [x, y, zoom]);
  useLayoutEffect(() => {
    if (saved) void setViewport(saved, { duration: 0 });
  }, [canvasId, saved, setViewport]);
  return saved;
}

function frameChanged(before: CameraFrame | undefined, after: CameraFrame) {
  if (!before) return !!after.inspection;
  if (before.inspection !== after.inspection) return true;
  return (
    before.width !== after.width ||
    before.height !== after.height ||
    (before.grouped && !after.grouped)
  );
}

function cameraForFrame(
  frame: CameraFrame,
  cards: readonly Node[],
  element: HTMLElement,
  manual: boolean
): CanvasViewportPosition {
  const { anchor, inspection } = frame;
  const target = cards.find((node) => node.id === inspection?.id);
  if (target) {
    return outsideFrame(target, anchor, element)
      ? revealCanvasCard(target, anchor, element)
      : anchor;
  }
  if (manual && cards.some((node) => isCardOnScreen(node, anchor, element))) return anchor;
  if (cards.some((node) => outsideFrame(node, anchor, element)))
    return fitMeasuredCards(cards, element);
  return anchor;
}

function useInspectionTarget(id?: string, request?: number) {
  return useMemo(() => {
    if (id == null || request == null) return undefined;
    return { id, request };
  }, [id, request]);
}

function sameCamera(left: CanvasViewportPosition, right: CanvasViewportPosition) {
  return left.x === right.x && left.y === right.y && left.zoom === right.zoom;
}

function useRestoreVisibleCards({
  canvasId,
  movement,
  viewportRef,
  viewport,
  nodes,
  inspection,
}: DocumentFrame & Readonly<{ movement: RefObject<Movement> }>) {
  const { getViewport, setViewport } = useReactFlow();
  const saved = useSavedCamera(canvasId, viewport);
  const comparison = useContext(ComparisonExplorer);
  const showing = useContext(DocumentVisible);
  const visible = useContext(WorkbenchDocumentVisibility);
  const cards = useRef(nodes);
  const enabled = showing && visible && nodes.length > 0 && nodes.every(hasCardArea);
  const grouped = nodes.some((node) => node.data.groupedSources != null);
  const lastFrame = useRef<CameraFrame>();
  const target = useInspectionTarget(inspection?.id, inspection?.request);
  useLayoutEffect(() => {
    cards.current = nodes;
  }, [nodes]);
  useLayoutEffect(() => {
    lastFrame.current = undefined;
  }, [canvasId]);
  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!enabled || !element) return;
    const recover = () => {
      if (!hasArea(element)) return;
      const previous = lastFrame.current;
      const current = getViewport();
      const frame: CameraFrame = {
        width: element.clientWidth,
        height: element.clientHeight,
        grouped,
        inspection: target,
        anchor: saved ?? previous?.anchor ?? current,
      };
      lastFrame.current = frame;
      if (!frameChanged(previous, frame)) return;
      const next = cameraForFrame(
        frame,
        cards.current,
        element,
        !!saved || movement.current !== 'automatic'
      );
      if (!sameCamera(current, next)) {
        void setViewport(next, { duration: 0 });
      }
    };
    recover();
    return observePaneSize(element, recover);
  }, [
    canvasId,
    movement,
    enabled,
    viewportRef,
    comparison,
    grouped,
    saved,
    target,
    getViewport,
    setViewport,
  ]);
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
function observePaneSize(pane: Element, recover: () => void): (() => void) | undefined {
  if (typeof ResizeObserver === 'undefined') return undefined;
  let frame: number | undefined;
  const observer = new ResizeObserver(() => {
    frame ??= requestAnimationFrame(() => {
      frame = undefined;
      recover();
    });
  });
  observer.observe(pane);
  const dock = pane.closest('[data-canvas-inspector-dock]');
  if (dock) observer.observe(dock);
  return () => {
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
  };
}

export function hasArea(element: HTMLElement) {
  return element.clientWidth > 0 && element.clientHeight > 0;
}

export function useCanvasViewportLifecycle({
  viewportRef,
  canvasStyle,
}: Readonly<{ viewportRef: RefObject<HTMLDivElement>; canvasStyle: CSSProperties }>): void {
  useEffect(() => {
    if (viewportRef.current == null) {
      return;
    }

    applyCanvasViewportStyle(viewportRef.current, canvasStyle);
  }, [canvasStyle, viewportRef]);
}

export type { CanvasViewportPosition };
