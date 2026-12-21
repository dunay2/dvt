/** Owns the single rendered and hit-tested geometry for algebraic drop choices. */
import type { Node, Rect } from '@xyflow/react';

export const CANVAS_ALGEBRAIC_DROP_INSET = 8;
export const CANVAS_ALGEBRAIC_DROP_PADDING = 8;
export const CANVAS_ALGEBRAIC_DROP_GAP = 4;

export function resolveCanvasAlgebraicDropGrid(operationCount: number): Readonly<{
  columns: number;
  rows: number;
}> {
  const columns = operationCount === 1 ? 1 : 2;
  return { columns, rows: Math.max(1, Math.ceil(operationCount / columns)) };
}

function dimension(node: Node, axis: 'width' | 'height'): number {
  return node.measured?.[axis] ?? node[axis] ?? 0;
}

function containsDropCenter(
  candidate: Node,
  draggedId: string,
  center: Readonly<{ x: number; y: number }>
): boolean {
  if (candidate.hidden || candidate.id === draggedId) return false;
  const width = dimension(candidate, 'width');
  const height = dimension(candidate, 'height');
  return (
    center.x >= candidate.position.x &&
    center.x <= candidate.position.x + width &&
    center.y >= candidate.position.y &&
    center.y <= candidate.position.y + height
  );
}

export function locateCanvasAlgebraicDrop(
  dragged: Node,
  nodes: readonly Node[]
): Readonly<{ target: Node; point: Rect }> | null {
  const center = {
    x: dragged.position.x + dimension(dragged, 'width') / 2,
    y: dragged.position.y + dimension(dragged, 'height') / 2,
  };
  const target = nodes.find((candidate) => containsDropCenter(candidate, dragged.id, center));
  if (!target) return null;
  const point = {
    width: dimension(target, 'width'),
    height: dimension(target, 'height'),
    x: center.x - target.position.x,
    y: center.y - target.position.y,
  };
  return { target, point };
}

function cellAt(position: number, extent: number, count: number): number | null {
  const offset = CANVAS_ALGEBRAIC_DROP_INSET + CANVAS_ALGEBRAIC_DROP_PADDING;
  const length = extent - offset * 2;
  const local = position - offset;
  if (local < 0 || local > length) return null;
  const cell = (length - CANVAS_ALGEBRAIC_DROP_GAP * (count - 1)) / count;
  if (cell <= 0) return null;
  const stride = cell + CANVAS_ALGEBRAIC_DROP_GAP;
  const index = Math.min(count - 1, Math.floor(local / stride));
  return local - index * stride <= cell ? index : null;
}

export function resolveCanvasAlgebraicDropIndex(
  args: Readonly<{
    operationCount: number;
    width: number;
    height: number;
    x: number;
    y: number;
  }>
): number | null {
  const { columns, rows } = resolveCanvasAlgebraicDropGrid(args.operationCount);
  const column = cellAt(args.x, args.width, columns);
  const row = cellAt(args.y, args.height, rows);
  if (row === null || column === null) return null;
  const index = row * columns + column;
  return index < args.operationCount ? index : null;
}
