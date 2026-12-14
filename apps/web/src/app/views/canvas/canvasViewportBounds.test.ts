import { it, expect } from 'vitest';
import { outsideFrame } from './canvasViewportBounds';
it('detects partial clipping of a footer or port after resizing the explorer', () => {
  const card = {
    id: 'a',
    data: {},
    position: { x: 12, y: 10 },
    measured: { width: 384, height: 230 },
  };
  const frame = { clientWidth: 410, clientHeight: 290 };
  const view = { x: 0, y: 0, zoom: 1 };
  expect(outsideFrame(card, view, frame)).toBe(false);
  expect(outsideFrame(card, view, { ...frame, clientHeight: 278 })).toBe(true);
  expect(outsideFrame(card, { ...view, x: -6 }, frame)).toBe(true);
  expect(outsideFrame(card, { ...view, zoom: 0.5 }, { ...frame, clientHeight: 150 })).toBe(false);
});
