/** Measure the visible controls relative to their own Flow, including in split editors. */
import type { CanvasFrameBounds } from './canvasViewportBounds';

export function measureCanvasFrame(pane: HTMLElement): CanvasFrameBounds {
  const { clientWidth, clientHeight } = pane;
  const origin = pane.getBoundingClientRect();
  const controls = Array.from(pane.querySelectorAll('.react-flow__minimap, .react-flow__controls'))
    .map((child) => child.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .map((rect) => ({
      left: rect.left - origin.left,
      right: rect.right - origin.left,
      top: rect.top - origin.top,
    }));
  return { clientWidth, clientHeight, controls };
}
