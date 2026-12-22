/** Only the new instance moves when a drop is already occupied. */
import { describe, expect, it } from 'vitest';
import { placeNewRelationalCard, placeCanvasCardInViewport } from './canvasRelationalUnplacedCards';

const join = Object.freeze({ x: 200, y: 200, width: 224, height: 76 });
const source = Object.freeze({ ...join, y: 100 });
const size = { width: 224, height: 76 };
describe('placing the next relational card', () => {
  it('keeps an exact free point even in a signed workspace', () => {
    const p = { x: -150, y: 210 };
    expect(placeNewRelationalCard(p, size, [join])).toEqual(p);
  });
  it('keeps the deliberate background point when only the automatic margins overlap', () => {
    const point = { x: 196, y: 116.5 };
    expect(placeNewRelationalCard(point, size, [join])).toEqual(point);
  });
  it('keeps the existing JOIN accessible after replacing a detached input', () => {
    expect(placeNewRelationalCard({ x: 220, y: 229 }, size, [source, join])).toEqual({
      x: 220,
      y: 300,
    });
    expect(join).toEqual({ x: 200, y: 200, ...size });
  });
  it('clears the entire row when the nearest neighbour is expanded', () => {
    const expanded = { ...source, y: 274, height: 240 };
    expect(placeNewRelationalCard({ x: 209, y: 240 }, size, [join, expanded])).toEqual({
      x: 209,
      y: 100,
    });
  });
  it('uses the nearer horizontal edge when vertical placement is blocked', () => {
    expect(placeNewRelationalCard({ x: 410, y: 206 }, size, [join])).toEqual({ x: 448, y: 206 });
  });
  it('reserves the occupied rectangle even when the visible area is full', () => {
    const point = placeCanvasCardInViewport(join, size, [join]);
    expect(Math.abs(point.y - join.y)).toBe(100);
  });
});
