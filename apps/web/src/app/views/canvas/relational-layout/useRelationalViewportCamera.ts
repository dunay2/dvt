/** Owned concern: project the session camera to DOM and reveal guarded keyboard focus. */
import {
  useCallback,
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type FocusEventHandler,
  type MutableRefObject,
  type RefObject,
} from 'react';
import { isCanvasElement } from '../../../components/canvas/canvasNodeInteractionBoundary';
import { useRelationalLayout } from './RelationalLayoutSession';

import {
  SELECTED_RELATIONAL_NODE,
  relationalAnchorBounds,
  useRelationalSelectionCenter,
} from './useRelationalSelectionCenter';

function revealOffset(start: number, end: number, low: number, high: number): number {
  if (start < low || end - start > high - low) return low - start;
  return end > high ? high - end : 0;
}

function revealRelationalAnchor(
  viewport: HTMLDivElement,
  anchor: Element,
  pan: (x: number, y: number) => void
): void {
  const frame = viewport.getBoundingClientRect();
  const bounds = relationalAnchorBounds(viewport, anchor, frame);
  if (Math.min(frame.width, frame.height, bounds.width, bounds.height) <= 0) return;
  const x = revealOffset(bounds.left, bounds.right, frame.left, frame.right);
  const y = revealOffset(bounds.top, bounds.bottom, frame.top, frame.bottom);
  if (x !== 0 || y !== 0) pan(x, y);
}

function useSelectedRelationalCardReveal(
  viewportRef: RefObject<HTMLDivElement>,
  latestPan: MutableRefObject<(x: number, y: number) => void>,
  autoFit: MutableRefObject<boolean>
): void {
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (viewport == null || typeof ResizeObserver === 'undefined') return;
    let width = viewport.clientWidth;
    const observer = new ResizeObserver(() => {
      const current = viewport.clientWidth;
      const narrower = current > 0 && current < width;
      if (!autoFit.current && narrower) {
        const selected = viewport.querySelector(SELECTED_RELATIONAL_NODE);
        if (selected != null) revealRelationalAnchor(viewport, selected, latestPan.current);
      }
      width = current;
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [autoFit, latestPan, viewportRef]);
}

function focusRelationalCard(
  { target, currentTarget: viewport }: FocusEvent<HTMLDivElement>,
  viewportRef: RefObject<HTMLDivElement>,
  latestPan: MutableRefObject<(x: number, y: number) => void>
): void {
  if (!isCanvasElement(target) || !target.matches(':focus-visible')) return;
  target.ownerDocument.defaultView?.requestAnimationFrame(() => {
    if (viewportRef.current !== viewport || !viewport.contains(target)) return;
    if (target.ownerDocument.activeElement !== target) return;
    revealRelationalAnchor(viewport, relationalFocusAnchor(viewport, target), latestPan.current);
  });
}

function relationalFocusAnchor(viewport: HTMLDivElement, target: Element): Element {
  const nested = target.closest('[data-canvas-viewport]');
  if (nested == null || nested === viewport) return target;
  return viewport.contains(nested) ? nested : target;
}

function centeredRelationalCamera(
  viewport: HTMLDivElement,
  content: HTMLDivElement,
  size: ReturnType<typeof useRelationalLayout>['contentSize']['current'],
  zoom: number
) {
  const leftPadding = viewport.ownerDocument.defaultView?.getComputedStyle(viewport).paddingLeft;
  const padding = Number.parseFloat(leftPadding ?? '0') || 0;
  const width = size?.width ?? content.offsetWidth;
  const centeredX = (viewport.clientWidth - width * zoom) / 2 - padding;
  return {
    x: Math.max(0, centeredX) - (size?.origin.x ?? 0) * zoom,
    y: -(size?.origin.y ?? 0) * zoom,
  };
}

export function useRelationalViewportCamera(
  viewportRef: RefObject<HTMLDivElement>,
  contentRef: RefObject<HTMLDivElement>,
  zoom: number
) {
  const { autoFit, camera, contentSize } = useRelationalLayout();
  const projectCamera = useCallback(
    (scale: number) => {
      if (contentRef.current != null)
        contentRef.current.style.translate = `${camera.current.x / scale}px ${camera.current.y / scale}px`;
    },
    [camera, contentRef]
  );
  const panBy = useCallback(
    (dx: number, dy: number, scale = zoom) => {
      autoFit.current = false;
      camera.current = { x: camera.current.x + dx, y: camera.current.y + dy };
      projectCamera(scale);
    },
    [autoFit, camera, projectCamera, zoom]
  );
  // Restore before wheel anchoring measures the new scale; React owns zoom only.
  useLayoutEffect(() => {
    projectCamera(zoom);
  }, [projectCamera, zoom]);

  const projectPointer = useCallback(
    (point: Pick<MouseEvent, 'clientX' | 'clientY'>) => {
      const surface = contentRef.current ?? viewportRef.current;
      if (surface == null) return undefined;
      const bounds = surface.getBoundingClientRect();
      return { x: (point.clientX - bounds.left) / zoom, y: (point.clientY - bounds.top) / zoom };
    },
    [contentRef, viewportRef, zoom]
  );

  const center = useCallback(
    (nextZoom: number) => {
      const viewport = viewportRef.current;
      const content = contentRef.current;
      if (viewport == null || content == null) return;
      camera.current = centeredRelationalCamera(viewport, content, contentSize.current, nextZoom);
      projectCamera(nextZoom);
    },
    [camera, contentRef, contentSize, projectCamera, viewportRef]
  );

  const centerSelection = useRelationalSelectionCenter(viewportRef, panBy);
  const latestPan = useRef(panBy);
  useLayoutEffect(() => {
    latestPan.current = panBy;
  }, [panBy]);
  useSelectedRelationalCardReveal(viewportRef, latestPan, autoFit);
  const onFocusCapture: FocusEventHandler<HTMLDivElement> = (event) => {
    focusRelationalCard(event, viewportRef, latestPan);
  };
  return {
    panBy,
    onFocusCapture,
    projectPointer,
    center,
    centerSelection,
  };
}
