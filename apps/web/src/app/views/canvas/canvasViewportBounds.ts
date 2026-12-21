/** Test the entire interactive card, including the port radius and action rail. */
import { getNodesBounds, getViewportForBounds, type Node, type Viewport } from '@xyflow/react';

export const CANVAS_FIT_VIEW_OPTIONS = { padding: 0.32, maxZoom: 0.82 } as const;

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
  if (!isCardOnScreen(node, camera, frame))
    return centerCard(node, Math.max(camera.zoom, 0.55), frame);
  return revealClippedCard(node, camera, frame);
}

/** A dock can clip a port without hiding the selection. Only correct the affected axis. */
function revealClippedCard(node: Node, camera: Viewport, frame: Frame): Viewport {
  const { width, height } = cardSize(node);
  const { zoom } = camera;
  const left = node.position.x * zoom;
  const top = node.position.y * zoom;
  const minX = port * zoom - left;
  const maxX = frame.clientWidth - (width + port) * zoom - left;
  const minY = -top;
  const maxY = frame.clientHeight - (height + actions) * zoom - top;
  if (maxX < minX || maxY < minY) return centerCard(node, zoom, frame);
  return {
    x: Math.min(maxX, Math.max(minX, camera.x)),
    y: Math.min(maxY, Math.max(minY, camera.y)),
    zoom,
  };
}

function centerCard(node: Node, preferredZoom: number, frame: Frame): Viewport {
  const { width, height } = cardSize(node);
  const widthLimit = frame.clientWidth / (width + 4 * port);
  const heightLimit = frame.clientHeight / (height + actions + 2 * port);
  const zoom = Math.max(MIN_CANVAS_ZOOM, Math.min(preferredZoom, widthLimit, heightLimit));
  return {
    zoom,
    x: frame.clientWidth / 2 - (node.position.x + width / 2) * zoom,
    y: frame.clientHeight / 2 - (node.position.y + (height + actions) / 2) * zoom,
  };
}

export function sameCamera(left: Viewport, right: Viewport) {
  return left.x === right.x && left.y === right.y && left.zoom === right.zoom;
}

export type CanvasReveal = Readonly<{ node: Node; camera: Viewport }>;

/** A density change can expand a card after a zoom. Never override a later gesture or
 * zoom back into the density that caused the previous measurement. */
export function recheckCanvasReveal(
  previous: CanvasReveal,
  node: Node,
  current: Viewport,
  frame: Frame
) {
  if (!sameCamera(previous.camera, current)) return current;
  const before = cardSize(previous.node);
  const after = cardSize(node);
  if (before.height === after.height && before.width === after.width) return current;
  if (!outsideFrame(node, current, frame)) return current;
  return revealClippedCard(node, current, frame);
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

export type CameraFrame = Readonly<{
  width: number;
  height: number;
  grouped: boolean;
  inspection?: Readonly<{ id: string; request: number }>;
  anchor: Viewport;
}>;

export function frameChanged(before: CameraFrame | undefined, after: CameraFrame) {
  if (!before) return !!after.inspection;
  if (before.inspection !== after.inspection) return true;
  return (
    before.width !== after.width ||
    before.height !== after.height ||
    (before.grouped && !after.grouped)
  );
}

export function cameraForFrame(
  frame: CameraFrame,
  cards: readonly Node[],
  element: Frame,
  manual: boolean
): Viewport {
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

function fitMeasuredCards(nodes: readonly Node[], surface: Frame) {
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

// A Flow can contain widely separated groups even after cards become compact.
export const MIN_CANVAS_ZOOM = 0.1;
export const MAX_CANVAS_ZOOM = 2;

export function validCanvasViewport(viewport: Viewport | null | undefined): viewport is Viewport {
  if (!viewport) return false;
  const { x, y, zoom } = viewport;
  return [x, y, zoom].every(Number.isFinite) && zoom >= MIN_CANVAS_ZOOM && zoom <= MAX_CANVAS_ZOOM;
}
