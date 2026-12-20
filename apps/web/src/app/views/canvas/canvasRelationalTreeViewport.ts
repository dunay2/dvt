/** Owned concern: calculate bounded zoom for measured relational-tree content. */
export const CANVAS_RELATIONAL_TREE_MIN_ZOOM = 0.35;
export const CANVAS_RELATIONAL_TREE_MAX_ZOOM = 2;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function calculateCanvasRelationalTreeFit({
  viewportWidth,
  viewportHeight,
  contentWidth,
  contentHeight,
  padding = 32,
  minimumZoom = 0,
}: Readonly<{
  viewportWidth: number;
  viewportHeight: number;
  contentWidth: number;
  contentHeight: number;
  padding?: number;
  minimumZoom?: number;
}>): number {
  if ([viewportWidth, viewportHeight, contentWidth, contentHeight].some((size) => size <= 0)) {
    return 1;
  }
  const availableWidth = Math.max(1, viewportWidth - padding * 2);
  const availableHeight = Math.max(1, viewportHeight - padding * 2);
  return Math.max(
    minimumZoom,
    Math.min(1, availableWidth / contentWidth, availableHeight / contentHeight)
  );
}

export function changeCanvasRelationalTreeZoom(
  current: number,
  delta: number,
  minimum = CANVAS_RELATIONAL_TREE_MIN_ZOOM
): number {
  return clamp(Math.round((current + delta) * 100) / 100, minimum, CANVAS_RELATIONAL_TREE_MAX_ZOOM);
}
