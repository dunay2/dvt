/** Test the entire interactive card, including the port radius and action rail. */
import { MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM } from '@dvt/contracts';
import {
  getNodesBounds,
  getViewportForBounds,
  type Node,
  type Rect,
  type Viewport,
} from '@xyflow/react';

export const CANVAS_FIT_VIEW_OPTIONS = { padding: 0.32, maxZoom: 0.82 } as const;

type LowerControl = Readonly<{ left: number; right: number; top: number }>;
export type CanvasFrameBounds = Pick<HTMLElement, 'clientWidth' | 'clientHeight'> &
  Readonly<{ controls?: readonly LowerControl[] }>;
type Frame = CanvasFrameBounds;
const port = 8;

// The wrapper reserves the entire action row before a sample is available.
function cardSize(node: Node) {
  return {
    width: node.measured?.width ?? node.width ?? 0,
    height: node.measured?.height ?? node.height ?? 0,
  };
}

export function cardResized(previous: Node, node: Node): boolean {
  const before = cardSize(previous);
  const after = cardSize(node);
  return before.height !== after.height || before.width !== after.width;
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
  const revealed = isCardOnScreen(node, camera, frame)
    ? revealClippedCard(node, camera, frame)
    : centerCard(node, Math.max(camera.zoom, 0.55), frame);
  return clearControls(node, revealed, frame);
}

function overlapsControls(node: Node, viewport: Viewport, frame: Frame): boolean {
  const { x, y, zoom } = viewport;
  const { width, height } = cardSize(node);
  const left = x + (node.position.x - port) * zoom;
  const right = left + (width + 2 * port) * zoom;
  const bottom = y + (node.position.y + height) * zoom;
  return (
    frame.controls?.some(
      (control) => bottom > control.top && left < control.right && right > control.left
    ) ?? false
  );
}

function besideControls(node: Node, camera: Viewport, frame: Frame): Viewport {
  const center = frame.clientWidth / 2;
  let start = 0;
  let end = frame.clientWidth;
  for (const control of frame.controls ?? []) {
    if (control.left < center) start = Math.max(start, control.right);
    else end = Math.min(end, control.left);
  }
  const next = revealClippedCard(
    node,
    { ...camera, x: camera.x - start },
    { clientWidth: end - start, clientHeight: frame.clientHeight }
  );
  return { ...next, x: next.x + start };
}

/** The minimap and camera controls occupy the lower corners of this pane only. */
function clearControls(node: Node, camera: Viewport, frame: Frame): Viewport {
  const controls = frame.controls;
  if (!controls?.length || !overlapsControls(node, camera, frame)) return camera;
  const top = Math.min(...controls.map((control) => control.top));
  const above = revealClippedCard(node, camera, {
    clientHeight: top,
    clientWidth: frame.clientWidth,
  });
  const beside = besideControls(node, camera, frame);
  if (above.zoom !== beside.zoom) return above.zoom > beside.zoom ? above : beside;
  const shift = (next: Viewport) => Math.hypot(next.x - camera.x, next.y - camera.y);
  return shift(above) <= shift(beside) ? above : beside;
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
  const maxY = frame.clientHeight - height * zoom - top;
  if (maxX < minX || maxY < minY) return centerCard(node, zoom, frame);
  return {
    x: Math.min(maxX, Math.max(minX, camera.x)),
    y: Math.min(maxY, Math.max(minY, camera.y)),
    zoom,
  };
}

function centerCard(node: Node, preferredZoom: number, frame: Frame): Viewport {
  return centerBounds({ ...node.position, ...cardSize(node) }, preferredZoom, frame);
}

function centerBounds(
  { x, y, width, height }: Rect,
  preferredZoom: number,
  frame: Frame
): Viewport {
  const widthLimit = frame.clientWidth / (width + 4 * port);
  const heightLimit = frame.clientHeight / (height + 2 * port);
  const zoom = Math.max(MIN_CANVAS_ZOOM, Math.min(preferredZoom, widthLimit, heightLimit));
  return {
    zoom,
    x: frame.clientWidth / 2 - (x + width / 2) * zoom,
    y: frame.clientHeight / 2 - (y + height / 2) * zoom,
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
  if (!cardResized(previous.node, node)) return current;
  if (!outsideFrame(node, current, frame)) return current;
  return clearControls(node, revealClippedCard(node, current, frame), frame);
}

export function outsideFrame(node: Node, viewport: Viewport, element: Frame) {
  const { zoom } = viewport;
  const x = node.position.x * zoom + viewport.x;
  const y = node.position.y * zoom + viewport.y;
  const { width, height } = cardSize(node);
  const right = x + (width + port) * zoom;
  const bottom = y + height * zoom;
  return (
    x < port * zoom ||
    y < 0 ||
    right > element.clientWidth ||
    bottom > element.clientHeight ||
    overlapsControls(node, viewport, element)
  );
}

export type CameraFrame = Readonly<{
  width: number;
  height: number;
  grouped: boolean;
  inspection?: Readonly<{ id: string; request: number }>;
  anchor: Viewport;
}>;

export function captureCameraFrame(
  before: CameraFrame | undefined,
  frame: Omit<CameraFrame, 'anchor'>,
  saved: Viewport | null,
  current: Viewport
): CameraFrame {
  // Expanding a group can run between onMove and the saved onMoveEnd camera.
  const unfolding = before?.grouped && !frame.grouped;
  return { ...frame, anchor: unfolding ? current : (saved ?? before?.anchor ?? current) };
}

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

/** Keep visible neighbours in an automatic frame without drawing distant branches back in. */
export function cameraForPlacement(
  card: Node,
  camera: Viewport,
  frame: Frame,
  neighbours: readonly Node[]
): Viewport {
  const revealed = revealCanvasCard(card, camera, frame);
  if (sameCamera(camera, revealed)) return camera;
  const visible = neighbours.filter(
    (node) => node.id !== card.id && hasCardArea(node) && !outsideFrame(node, camera, frame)
  );
  if (!visible.some((node) => outsideFrame(node, revealed, frame))) return revealed;
  const together = centerBounds(getNodesBounds([...visible, card]), camera.zoom, frame);
  return outsideFrame(card, together, frame) ? revealed : together;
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

export function validCanvasViewport(viewport: Viewport | null | undefined): viewport is Viewport {
  if (!viewport) return false;
  const { x, y, zoom } = viewport;
  return [x, y, zoom].every(Number.isFinite) && zoom >= MIN_CANVAS_ZOOM && zoom <= MAX_CANVAS_ZOOM;
}
