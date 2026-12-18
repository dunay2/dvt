import { describe, it, expect } from 'vitest';
import { resolveCanvasGrid, initialCanvasNodePosition } from './canvasNodePlacement';

describe('card interaction clearance', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const old = Object.fromEntries(
    ids.map((id, i) => [id, { x: (i % 3) * 448, y: Math.floor(i / 3) * 224 }])
  );
  it('reserves the footer on automatic rows and preserves manual placement', () => {
    const grid = resolveCanvasGrid(ids, old);
    expect(grid.d!.y - grid.a!.y).toBeGreaterThanOrEqual(320);
    const custom = { ...old, c: { x: 12, y: 80 } };
    expect(resolveCanvasGrid(ids, custom)).toEqual(custom);
  });
  it('finds another row for a new card whose default position has already been taken', () => {
    const a = initialCanvasNodePosition(1);
    const grid = resolveCanvasGrid(['a', 'b'], { a });
    expect(grid.a).toEqual(a);
    expect(grid.b!.y).toBeGreaterThanOrEqual(a.y + 320);
  });
});
