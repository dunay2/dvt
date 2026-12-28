/** Owned concern: manage measured fit, zoom and pointer panning for the tree viewport. */
import { useCallback, useLayoutEffect, useRef } from 'react';
import type { FocusEventHandler, RefObject } from 'react';
import { useCanvasRelationalTreeWheelZoom } from './useCanvasRelationalTreeWheelZoom';
import {
  CANVAS_RELATIONAL_TREE_MIN_ZOOM,
  calculateCanvasRelationalTreeFit,
  changeCanvasRelationalTreeZoom,
} from './canvasRelationalTreeViewport';
import { useRelationalViewportPan } from './relational-layout/useRelationalViewportPan';
import { useRelationalLayout } from './relational-layout/RelationalLayoutSession';
import { useRelationalViewportCamera } from './relational-layout/useRelationalViewportCamera';
export function useCanvasRelationalTreeViewport(
  fitPadding = 32,
  selectedStagedOperationId?: string | null
): Readonly<{
  viewportRef: RefObject<HTMLDivElement>;
  contentRef: RefObject<HTMLDivElement>;
  zoom: number;
  minimumZoom: number;
  changeZoom: (delta: number) => void;
  fit: () => void;
  centerSelection: () => void;
  stopAutoFit: () => void;
  projectPointer: ReturnType<typeof useRelationalViewportCamera>['projectPointer'];
  onFocusCapture: FocusEventHandler<HTMLDivElement>;
}> &
  ReturnType<typeof useRelationalViewportPan> {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { autoFit, zoom, setZoom, minimumZoom, setMinimumZoom, contentSize, setExtent } =
    useRelationalLayout();
  const { panBy, onFocusCapture, projectPointer, center, centerSelection } =
    useRelationalViewportCamera(viewportRef, contentRef, zoom, selectedStagedOperationId);
  const pan = useRelationalViewportPan(panBy);
  const setManualZoom = useCallback(
    (value: number) => {
      autoFit.current = false;
      setZoom(value);
    },
    [autoFit, setZoom]
  );
  useCanvasRelationalTreeWheelZoom(
    viewportRef,
    contentRef,
    zoom,
    setManualZoom,
    minimumZoom,
    panBy
  );
  const fitMode = useRef<'readable' | 'overview'>('readable');
  const frameGraph = useCallback(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (viewport == null || content == null) return;
    if (
      viewport.clientWidth <= 0 ||
      viewport.clientHeight <= 0 ||
      content.offsetWidth <= 0 ||
      content.offsetHeight <= 0
    )
      return;
    const nextZoom = calculateCanvasRelationalTreeFit({
      viewportWidth: viewport.clientWidth,
      viewportHeight: viewport.clientHeight,
      contentWidth: contentSize.current?.width ?? content.offsetWidth,
      contentHeight: contentSize.current?.height ?? content.offsetHeight,
      padding: fitPadding,
      minimumZoom: fitMode.current === 'readable' ? CANVAS_RELATIONAL_TREE_MIN_ZOOM : 0,
    });
    autoFit.current = true;
    setExtent(null);
    setZoom(nextZoom);
    setMinimumZoom(Math.min(CANVAS_RELATIONAL_TREE_MIN_ZOOM, nextZoom));
    requestAnimationFrame(() => {
      if (autoFit.current) center(nextZoom);
    });
  }, [autoFit, center, contentSize, fitPadding, setExtent, setMinimumZoom, setZoom]);
  const fit = useCallback(() => {
    fitMode.current = 'overview';
    frameGraph();
  }, [frameGraph]);

  useLayoutEffect(() => {
    const refresh = (): void => {
      if (autoFit.current) frameGraph();
    };
    const frame = requestAnimationFrame(refresh);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(refresh);
    if (viewportRef.current != null) observer?.observe(viewportRef.current, { box: 'border-box' });
    if (contentRef.current != null) observer?.observe(contentRef.current, { box: 'border-box' });
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [autoFit, frameGraph]);

  const changeZoom = useCallback(
    (delta: number) => {
      autoFit.current = false;
      setZoom((current) => changeCanvasRelationalTreeZoom(current, delta, minimumZoom));
    },
    [autoFit, minimumZoom, setZoom]
  );

  return {
    viewportRef,
    contentRef,
    zoom,
    minimumZoom,
    changeZoom,
    fit,
    centerSelection,
    stopAutoFit: () => {
      autoFit.current = false;
    },
    onFocusCapture,
    projectPointer,
    ...pan,
  };
}
