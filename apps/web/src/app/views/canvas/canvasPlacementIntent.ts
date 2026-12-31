/** Deliver admitted placements to the camera of this workbench only. */
import { useReactFlow, type Node, type Viewport } from '@xyflow/react';
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  type MutableRefObject,
  type RefObject,
} from 'react';
import { hasCardArea, cameraForPlacement, sameCamera } from './canvasViewportBounds';
import { measureCanvasFrame } from './measureCanvasFrame';

export type CanvasPlacementReceiver = (id: string) => void;

export const CanvasPlacementIntent =
  createContext<MutableRefObject<CanvasPlacementReceiver | null> | null>(null);

type Placement = Readonly<{ id: string; camera: Viewport }>;
type DocumentFit = { canvasId: string | undefined; fitted: boolean };
export type CanvasCameraMovement = 'automatic' | 'control' | 'manual';
export type CanvasCameraSurface = Readonly<{
  canvasId: string | undefined;
  viewport: Viewport | null;
  viewportRef: RefObject<HTMLDivElement>;
  onViewportChange?: (position: Viewport) => void;
}>;

function automaticNeighbours(
  nodes: readonly Node[],
  viewport: Viewport | null,
  movement: RefObject<CanvasCameraMovement>
) {
  return viewport == null && movement.current === 'automatic' ? nodes : [];
}

export function useNotifyCanvasPlacement() {
  const receiver = useContext(CanvasPlacementIntent);
  return useCallback((id: string) => receiver?.current?.(id), [receiver]);
}

function usePlacementRequest(canvasId: string | undefined, frame: MutableRefObject<DocumentFit>) {
  const receiver = useContext(CanvasPlacementIntent);
  const pending = useRef<Placement>();
  const { getViewport } = useReactFlow();
  useLayoutEffect(() => {
    if (!receiver || !canvasId) return;
    const accept = (id: string) => {
      frame.current = { canvasId, fitted: true };
      pending.current = { id, camera: getViewport() };
    };
    receiver.current = accept;
    return () => {
      if (receiver.current === accept) receiver.current = null;
      pending.current = undefined;
    };
  }, [receiver, canvasId, frame, getViewport]);

  return pending;
}

/** Never replay an insertion after a different camera or document wins. */
export function useCanvasPlacementReveal(
  { canvasId, viewport, viewportRef: pane, onViewportChange }: CanvasCameraSurface,
  frame: MutableRefObject<DocumentFit>,
  nodes: readonly Node[],
  movement: RefObject<CanvasCameraMovement>
) {
  const pending = usePlacementRequest(onViewportChange ? canvasId : undefined, frame);
  const { getViewport, setViewport } = useReactFlow();
  useLayoutEffect(() => {
    const request = pending.current;
    const surface = pane.current;
    if (!request || !surface) return;
    const card = nodes.find((node) => node.id === request.id);
    if (!card || !hasCardArea(card)) return;
    pending.current = undefined;
    if (!sameCamera(request.camera, getViewport())) return;
    const next = cameraForPlacement(
      card,
      request.camera,
      measureCanvasFrame(surface),
      automaticNeighbours(nodes, viewport, movement)
    );
    if (!sameCamera(request.camera, next)) void setViewport(next, { duration: 0 });
  }, [nodes, pane, getViewport, setViewport, pending, viewport, movement]);
}
