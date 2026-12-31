/** Exercise centering independently of the size and position of the whole graph. */
import { describe, expect, it } from 'vitest';
import { relationalSelectionFrame } from './relationalSelectionFrame';
const frame = { left: 120, top: 50, width: 582, height: 490 };
const card = { left: 925, top: 330, width: 54, height: 18 };
describe('Model selection camera', () => {
  it('uses the available space above the toolbar even after an 18% overview', () => {
    expect(relationalSelectionFrame({ frame, card, zoom: 0.18, toolbarTop: 480 })).toEqual({
      zoom: 1,
      x: 411,
      y: 265,
    });
  });
  it('keeps a readable manual zoom and measures the pan after the scale change', () => {
    const full = { ...card, width: 360, height: 120 };
    expect(relationalSelectionFrame({ frame, card: full, zoom: 1.2 })).toEqual({
      zoom: 1.2,
      x: 411,
      y: 295,
    });
  });
  it('fits a wide card inside the remaining pane instead of fitting the tree', () => {
    const next = relationalSelectionFrame({ frame, card: { ...card, width: 700 }, zoom: 1 });
    expect(next?.zoom).toBeCloseTo((582 - 32) / 700);
    expect(next?.zoom).toBeGreaterThan(0.7);
  });
  it('does not disturb a hidden or unmeasured surface', () => {
    expect(relationalSelectionFrame({ frame: { ...frame, width: 0 }, card, zoom: 1 })).toBeNull();
    expect(relationalSelectionFrame({ frame, card: { ...card, height: 0 }, zoom: 1 })).toBeNull();
  });
});
