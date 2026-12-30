/** Test the entire interactive card, including the port radius and action rail. */
import type { Node, Viewport } from '@xyflow/react';

export function hasCardArea(node: Node): boolean {
  return (
    (node.measured?.width ?? node.width ?? 0) > 0 && (node.measured?.height ?? node.height ?? 0) > 0
  );
}

export function outsideFrame(
  node: Node,
  viewport: Viewport,
  element: Pick<HTMLElement, 'clientWidth' | 'clientHeight'>
) {
  const { zoom } = viewport;
  const x = node.position.x * zoom + viewport.x;
  const y = node.position.y * zoom + viewport.y;
  const right = x + ((node.measured?.width ?? node.width ?? 0) + 8) * zoom;
  const bottom = y + ((node.measured?.height ?? node.height ?? 0) + 44) * zoom;
  return x < 8 * zoom || y < 0 || right > element.clientWidth || bottom > element.clientHeight;
}

// A Flow can contain widely separated groups even after cards become compact.
export const MIN_CANVAS_ZOOM = 0.1;
export const MAX_CANVAS_ZOOM = 2;

export function validCanvasViewport(viewport: Viewport | null | undefined): viewport is Viewport {
  if (!viewport) return false;
  const { x, y, zoom } = viewport;
  return [x, y, zoom].every(Number.isFinite) && zoom >= MIN_CANVAS_ZOOM && zoom <= MAX_CANVAS_ZOOM;
}
