/** Measure a focused relation with its reachable connection in viewport pixels. */
import { outputCardSelector, SELECTED_RELATIONAL_NODE } from './relationalBoundaryFocus';

type Bounds = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom' | 'width' | 'height'>;

function contain(base: Bounds, element: Element | null | undefined, frame: Bounds): Bounds {
  if (!element) return base;
  const rect = element.getBoundingClientRect();
  if (Math.min(rect.width, rect.height) <= 0) return base;
  const left = Math.min(base.left, rect.left);
  const right = Math.max(base.right, rect.right);
  const top = Math.min(base.top, rect.top);
  const bottom = Math.max(base.bottom, rect.bottom);
  const width = right - left;
  const height = bottom - top;
  if (Math.max(width - frame.width, height - frame.height) > 0) return base;
  return { left, right, top, bottom, width, height };
}

function outgoingAction(viewport: HTMLElement, relationId: string): Element | undefined {
  const edges = viewport.querySelectorAll<SVGPathElement>('[data-insert-producer]');
  for (const edge of edges) {
    if (edge.dataset.insertProducer !== relationId) continue;
    return edge.parentElement?.querySelector('[data-slot="canvas-insert-point"]') ?? undefined;
  }
  return undefined;
}

function reachesOutput(terminal: Element | null): boolean {
  if (!terminal) return false;
  const { left, top, width, height } = terminal.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + height / 2;
  return terminal.contains(terminal.ownerDocument.elementFromPoint?.(x, y) ?? null);
}

function relationalAnchorBounds(
  viewport: HTMLDivElement,
  anchor: Element,
  frame: Bounds,
  manual: boolean
): Bounds {
  const card = (anchor.closest('[data-compact-join]') ?? anchor).getBoundingClientRect();
  const id = (anchor as HTMLElement).dataset?.relationId;
  const terminal = viewport.querySelector(outputCardSelector);
  if (anchor === terminal)
    return contain(
      card,
      viewport.querySelector('[data-slot="canvas-relational-output-edge"]'),
      frame
    );
  if (!id) return card;
  const action = contain(card, outgoingAction(viewport, id), frame);
  if (manual && reachesOutput(terminal)) return action;
  return contain(action, terminal, frame);
}

function revealOffset(start: number, end: number, low: number, high: number): number {
  // Clamp movement between the two frame boundaries, giving priority to the leading edge.
  return Math.max(low - start, Math.min(0, high - end));
}

export function revealRelationalAnchor(
  viewport: HTMLDivElement,
  anchor: Element,
  pan: (x: number, y: number) => void,
  manual = false
): void {
  const rect = viewport.getBoundingClientRect();
  const toolbar = viewport.parentElement?.querySelector(
    '[data-slot="canvas-relational-tree-zoom-controls"]'
  );
  const toolbarTop = toolbar?.getBoundingClientRect().top ?? rect.bottom;
  const bottom = toolbarTop > rect.top ? Math.min(toolbarTop, rect.bottom) : rect.bottom;
  const frame: Bounds = {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom,
    width: rect.width,
    height: bottom - rect.top,
  };
  const bounds = relationalAnchorBounds(viewport, anchor, frame, manual);
  if (Math.min(frame.width, frame.height, bounds.width, bounds.height) <= 0) return;
  const x = revealOffset(bounds.left, bounds.right, frame.left, frame.right);
  const y = revealOffset(bounds.top, bounds.bottom, frame.top, frame.bottom);
  if (x !== 0 || y !== 0) pan(x, y);
}

export function revealSelection(
  viewport: HTMLDivElement,
  pan: (x: number, y: number) => void,
  manual = false
): void {
  const inspectingOutput = viewport.closest('[data-inspecting-output="true"]');
  const selector = inspectingOutput ? outputCardSelector : SELECTED_RELATIONAL_NODE;
  const selected = viewport.querySelector(selector);
  if (selected) revealRelationalAnchor(viewport, selected, pan, manual);
}
