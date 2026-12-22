import { it, expect } from 'vitest';
import {
  outsideFrame,
  revealCanvasCard,
  isCardOnScreen,
  recheckCanvasReveal,
} from './canvasViewportBounds';
it('detects partial clipping of a footer or port after resizing the explorer', () => {
  const card = {
    id: 'a',
    data: {},
    position: { x: 12, y: 10 },
    measured: { width: 384, height: 230 + 44 },
  };
  const frame = { clientWidth: 410, clientHeight: 290 };
  const view = { x: 0, y: 0, zoom: 1 };
  expect(outsideFrame(card, view, frame)).toBe(false);
  expect(outsideFrame(card, view, { ...frame, clientHeight: 278 })).toBe(true);
  expect(outsideFrame(card, { ...view, x: -6 }, frame)).toBe(true);
  expect(outsideFrame(card, { ...view, zoom: 0.5 }, { ...frame, clientHeight: 150 })).toBe(false);
});

it('uses fixed card size for resize recovery before a renderer has measured the ports', () => {
  const card = { id: 'a', data: {}, position: { x: 16, y: 10 }, width: 244, height: 72 };
  const view = { x: 0, y: 0, zoom: 1 };
  const panel = { clientWidth: 250, clientHeight: 165 };
  expect(outsideFrame(card, view, panel)).toBe(true);
  expect(outsideFrame({ ...card, measured: { width: 205, height: 60 } }, view, panel)).toBe(false);
});

const card = {
  id: 'model',
  data: {},
  position: { x: 650, y: 320 },
  measured: { width: 386, height: 125 + 44 },
};
const camera = { x: 24, y: -34, zoom: 0.64 };
const narrow = { clientWidth: 282, clientHeight: 710 };

const lowerCorners = {
  clientWidth: 1000,
  clientHeight: 600,
  controls: [
    { left: 10, right: 48, top: 460 },
    { left: 780, right: 990, top: 430 },
  ],
};

it('does not count the measured action row twice at the edge of the minimap', () => {
  const view = { x: -90, y: -16, zoom: 1 };
  const rendered = { ...card, measured: { width: 386, height: 125 } };
  expect(outsideFrame(rendered, view, lowerCorners)).toBe(false);
  expect(revealCanvasCard(rendered, view, lowerCorners)).toEqual(view);
  expect(outsideFrame(rendered, { ...view, y: -14 }, lowerCorners)).toBe(true);
  expect(revealCanvasCard(rendered, { ...view, y: -14 }, lowerCorners)).toEqual({
    ...view,
    y: -15,
  });
});

it('moves a card up when only its action is behind the minimap', () => {
  const view = { x: 0, y: -20, zoom: 1 };
  const next = revealCanvasCard(card, view, lowerCorners);
  expect(next.zoom).toBe(1);
  expect(next.y + 320 + 125 + 44).toBeLessThanOrEqual(430);
  expect(next.x + 650 + 386 + 8).toBeLessThanOrEqual(1000);
});

it('slides beside the controls when that keeps more of the manual frame', () => {
  const view = { x: -609, y: 92, zoom: 1 };
  const next = revealCanvasCard(card, view, lowerCorners);
  expect(next.zoom).toBe(1);
  expect(next.x + 650 - 8).toBeGreaterThanOrEqual(48);
  expect(next.y).toBe(92);
  expect(revealCanvasCard(card, view, { ...lowerCorners, controls: [] })).toEqual(view);
});

it('preserves the zoom beside a minimap when the space above would require shrinking', () => {
  const view = { x: -98, y: -120, zoom: 1 };
  const pane = {
    ...lowerCorners,
    clientHeight: 380,
    controls: [{ left: 780, right: 990, top: 150 }],
  };
  const next = revealCanvasCard(card, view, pane);
  expect(next.zoom).toBe(1);
  expect(next.x + 650 + 386 + 8).toBeLessThanOrEqual(780);
  expect(next.y).toBe(view.y);
});

it('rechecks the pointer area if a compact card expands over the minimap', () => {
  const compact = { ...card, measured: { width: 300, height: 50 } };
  const view = { x: 0, y: -12, zoom: 1 };
  const expanded = { ...compact, measured: { width: 300, height: 125 + 44 } };
  const next = recheckCanvasReveal({ node: compact, camera: view }, expanded, view, lowerCorners);
  expect(next.y + 320 + 125 + 44).toBeLessThanOrEqual(430);
  expect(next.zoom).toBe(view.zoom);
});

it('reveals an inspected card with both ports and its action reachable, preserving a usable zoom', () => {
  expect(isCardOnScreen(card, camera, narrow)).toBe(false);
  const next = revealCanvasCard(card, camera, narrow);
  expect(next.zoom).toBe(camera.zoom);
  expect(next.x + (650 + 193) * next.zoom).toBeCloseTo(narrow.clientWidth / 2);
  expect(outsideFrame(card, next, narrow)).toBe(false);
  expect(isCardOnScreen(card, next, narrow)).toBe(true);
});

it('distinguishes partial clipping from total disappearance and bounds a deliberate reveal', () => {
  const shifted = { x: -400, y: -200, zoom: 1 };
  expect(isCardOnScreen(card, shifted, narrow)).toBe(true);
  expect(outsideFrame(card, shifted, narrow)).toBe(true);
  const short = { ...narrow, clientHeight: 99 };
  const next = revealCanvasCard(card, shifted, short);
  expect(next.zoom).toBeLessThan(1);
  expect(outsideFrame(card, next, short)).toBe(false);
});

it('keeps the visible axis and shifts only clipped pixels when the inspector opens', () => {
  const view = { x: -310, y: -214, zoom: 0.75 };
  const frame = { clientWidth: 464, clientHeight: 438 };
  const next = revealCanvasCard(card, view, frame);
  expect(next).toEqual({ ...view, x: -319 });
  expect(outsideFrame(card, next, frame)).toBe(false);
  expect(revealCanvasCard(card, next, frame)).toEqual(next);
});

it('retains a deliberately small zoom when only the bottom of the card is clipped', () => {
  const view = { x: -110, y: -20, zoom: 0.4 };
  const frame = { clientWidth: 570, clientHeight: 160 };
  const next = revealCanvasCard(card, view, frame);
  expect(next.zoom).toBe(view.zoom);
  expect(next.x).toBe(view.x);
  expect(next.y).toBeCloseTo(-35.6);
  expect(outsideFrame(card, next, frame)).toBe(false);
});

it('rechecks the expanded card after crossing the automatic density boundary', () => {
  const compact = { ...card, measured: { width: 386, height: 50 + 44 } };
  const pane = { clientWidth: 516, clientHeight: 265 };
  const restored = { x: -430, y: -116, zoom: 0.8 };
  expect(outsideFrame(compact, restored, pane)).toBe(false);
  expect(outsideFrame(card, restored, pane)).toBe(true);
  const reveal = { node: compact, camera: restored };
  const next = recheckCanvasReveal(reveal, card, restored, pane);
  expect(next.zoom).toBe(restored.zoom);
  expect(outsideFrame(card, next, pane)).toBe(false);
  const panned = { ...restored, x: -800 };
  expect(recheckCanvasReveal(reveal, card, panned, pane)).toBe(panned);
  expect(
    recheckCanvasReveal(reveal, { ...compact, position: { x: 1200, y: 0 } }, restored, pane)
  ).toBe(restored);
});

it('keeps an unmeasured or zero-area pane from inventing a camera', () => {
  expect(revealCanvasCard(card, camera, { ...narrow, clientWidth: 0 })).toBe(camera);
  expect(revealCanvasCard({ ...card, measured: {} }, camera, narrow)).toBe(camera);
});
