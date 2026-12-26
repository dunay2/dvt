/** Provide gesture coordinates and the disclosure threshold without subscribing graph owners to renderer startup. */
import { useReactFlow, useStore, type ReactFlowInstance } from '@xyflow/react';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';

import { CANVAS_NODE_DROP_GRAPH_ANCHOR } from './canvasNodeDropPayload';

type Projection = Readonly<{
  screenToFlowPosition: ReactFlowInstance['screenToFlowPosition'];
  atMaximumZoom: boolean;
}>;
const Viewport = createContext<Projection | null>(null);

export function CanvasViewportProjection({ children }: Readonly<{ children: ReactNode }>) {
  const { screenToFlowPosition } = useReactFlow();
  const atMaximumZoom = useStore(({ transform, maxZoom }) => transform[2] >= maxZoom);
  const projection = useMemo(
    () => ({ screenToFlowPosition, atMaximumZoom }),
    [screenToFlowPosition, atMaximumZoom]
  );
  return <Viewport.Provider value={projection}>{children}</Viewport.Provider>;
}

export function useCanvasViewportProjection(): Projection {
  const projection = useContext(Viewport);
  if (!projection) throw new Error('Canvas viewport projection is missing');
  return projection;
}

export function useCanvasDropPosition() {
  const { screenToFlowPosition } = useCanvasViewportProjection();
  return useCallback(
    ({ clientX, clientY }: Pick<DragEvent, 'clientX' | 'clientY'>) => {
      const point = screenToFlowPosition({ x: clientX, y: clientY }, { snapToGrid: false });
      return {
        x: point.x - CANVAS_NODE_DROP_GRAPH_ANCHOR.x,
        y: point.y - CANVAS_NODE_DROP_GRAPH_ANCHOR.y,
      };
    },
    [screenToFlowPosition]
  );
}
