/** Owned concern: apply imperative React Flow viewport effects for the Canvas viewport. */
import { useReactFlow, type Node } from '@xyflow/react';
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react';

import { applyCanvasViewportStyle } from './canvasViewportStyle';

type CanvasViewportPosition = Readonly<{ x: number; y: number; zoom: number }>;

export const CANVAS_FIT_VIEW_OPTIONS = { padding: 0.32, maxZoom: 0.82 } as const;

function cardsMeasured(nodes: readonly Node[]): boolean {
  return nodes.length > 0 && nodes.every(({ measured }) => measured?.width && measured.height);
}

/** Fit a document only once all its cards have dimensions. Never follow an edit or manual pan. */
export function useCanvasDocumentFraming(
  canvasId: string | undefined,
  viewport: CanvasViewportPosition | null,
  nodes: readonly Node[]
) {
  const { fitView } = useReactFlow();
  const frame = useRef({ canvasId, fitted: false });
  const manual = useRef(false);
  useLayoutEffect(() => {
    if (frame.current.canvasId !== canvasId) {
      frame.current = { canvasId, fitted: false };
      manual.current = false;
    }
    if (!canvasId || viewport != null) return;
    if (frame.current.fitted || manual.current) return;
    if (!cardsMeasured(nodes)) return;
    frame.current.fitted = true;
    void fitView(CANVAS_FIT_VIEW_OPTIONS);
  }, [canvasId, viewport, nodes, fitView]);
  return manual;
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

  useEffect(() => {
    if (viewport == null) {
      return;
    }

    reactFlow.setViewport(viewport, { duration: 0 }).catch(() => undefined);
  }, [reactFlow, viewport]);
}

export type { CanvasViewportPosition, CanvasViewportReactFlowApi };
