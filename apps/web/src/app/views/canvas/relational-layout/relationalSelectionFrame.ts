/** Derive a readable focus point for one operation within its measured panel. */
import {
  CANVAS_RELATIONAL_TREE_MIN_ZOOM,
  calculateCanvasRelationalTreeFit,
} from '../canvasRelationalTreeViewport';

type Bounds = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
export function relationalSelectionFrame({
  frame,
  card,
  zoom,
  toolbarTop,
}: Readonly<{
  frame: Bounds;
  card: Bounds;
  zoom: number;
  toolbarTop?: number;
}>) {
  const height = Math.min(frame.height, (toolbarTop ?? Number.POSITIVE_INFINITY) - frame.top);
  if (Math.min(frame.width, height, card.width, card.height, zoom) <= 0) return null;
  const preferred = Math.max(1, zoom);
  const fit = calculateCanvasRelationalTreeFit({
    viewportWidth: frame.width,
    viewportHeight: height,
    contentWidth: (card.width * preferred) / zoom,
    contentHeight: (card.height * preferred) / zoom,
    padding: 16,
  });
  return {
    zoom: Math.max(CANVAS_RELATIONAL_TREE_MIN_ZOOM, preferred * fit),
    x: frame.left + frame.width / 2,
    y: frame.top + height / 2,
  };
}
