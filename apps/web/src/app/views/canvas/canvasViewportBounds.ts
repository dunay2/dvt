/** Test the entire interactive card, including the port radius and action rail. */
import type { Node, Viewport } from '@xyflow/react';

type Frame = Pick<HTMLElement, 'clientWidth' | 'clientHeight'>;
const port = 8;
const actions = 44;

function cardSize(node: Node) {
  return {
    width: node.measured?.width ?? node.width ?? 0,
    height: node.measured?.height ?? node.height ?? 0,
  };
}

export function hasCardArea(node: Node): boolean {
  const size = cardSize(node);
  return size.width > 0 && size.height > 0;
}

/** A partial card may be deliberate after a pan. Reframing is a separate intent. */
export function isCardOnScreen(node: Node, viewport: Viewport, frame: Frame): boolean {
  const size = cardSize(node);
  const x = node.position.x * viewport.zoom + viewport.x;
  const y = node.position.y * viewport.zoom + viewport.y;
  return (
    x < frame.clientWidth &&
    x + size.width * viewport.zoom > 0 &&
    y < frame.clientHeight &&
    y + size.height * viewport.zoom > 0
  );
}

/** A reveal changes the camera only. It never writes positions or selects an execution output. */
export function revealCanvasCard(node: Node, camera: Viewport, frame: Frame): Viewport {
  if (!hasCardArea(node)) return camera;
  if (Math.min(frame.clientWidth, frame.clientHeight) <= 0) return camera;
  const { width, height } = cardSize(node);
  const widthLimit = frame.clientWidth / (width + 4 * port);
  const heightLimit = frame.clientHeight / (height + actions + 2 * port);
  const readableZoom = Math.max(camera.zoom, 0.55);
  const zoom = Math.max(MIN_CANVAS_ZOOM, Math.min(readableZoom, widthLimit, heightLimit));
  return {
    zoom,
    x: frame.clientWidth / 2 - (node.position.x + width / 2) * zoom,
    y: frame.clientHeight / 2 - (node.position.y + (height + actions) / 2) * zoom,
  };
}

export function outsideFrame(node: Node, viewport: Viewport, element: Frame) {
  const { zoom } = viewport;
  const x = node.position.x * zoom + viewport.x;
  const y = node.position.y * zoom + viewport.y;
  const { width, height } = cardSize(node);
  const right = x + (width + port) * zoom;
  const bottom = y + (height + actions) * zoom;
  return x < port * zoom || y < 0 || right > element.clientWidth || bottom > element.clientHeight;
}

// A Flow can contain widely separated groups even after cards become compact.
export const MIN_CANVAS_ZOOM = 0.1;
export const MAX_CANVAS_ZOOM = 2;

export function validCanvasViewport(viewport: Viewport | null | undefined): viewport is Viewport {
  if (!viewport) return false;
  const { x, y, zoom } = viewport;
  return [x, y, zoom].every(Number.isFinite) && zoom >= MIN_CANVAS_ZOOM && zoom <= MAX_CANVAS_ZOOM;
}
