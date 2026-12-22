/** Center the selected operation after the measured zoom has committed. */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useRelationalLayout } from './RelationalLayoutSession';
import { relationalSelectionFrame } from './relationalSelectionFrame';

export const SELECTED_RELATIONAL_NODE =
  '[data-slot="canvas-relational-tree-node"][aria-selected="true"]';

/** Reveal the operation and its outgoing action together when both fit. */
export function relationalAnchorBounds(viewport: HTMLDivElement, anchor: Element, frame: DOMRect) {
  const box = anchor.getBoundingClientRect();
  const id = anchor.matches('[data-relation-id]')
    ? (anchor as HTMLElement).dataset.relationId
    : null;
  if (!id) return box;
  const paths = viewport.querySelectorAll<SVGPathElement>('[data-insert-producer]');
  const owner = Array.from(paths).find((path) => path.dataset.insertProducer === id);
  const control = owner?.parentElement?.querySelector('[data-slot="canvas-insert-point"]');
  if (!control) return box;
  const action = control.getBoundingClientRect();
  const right = Math.max(box.right, action.right + 4);
  if (right - box.left > frame.width) return box;
  return {
    left: box.left,
    right,
    top: box.top,
    bottom: box.bottom,
    width: box.width,
    height: box.height,
  };
}

function frameSelected(viewport: HTMLDivElement, zoom: number) {
  const node = viewport.querySelector(SELECTED_RELATIONAL_NODE);
  if (!node) return null;
  const card = node.closest('[data-slot="canvas-relational-card"]') ?? node;
  const toolbar = viewport.parentElement?.querySelector(
    '[data-slot="canvas-relational-tree-zoom-controls"]'
  );
  const target = relationalSelectionFrame({
    frame: viewport.getBoundingClientRect(),
    card: card.getBoundingClientRect(),
    zoom,
    toolbarTop: toolbar?.getBoundingClientRect().top,
  });
  return target && { card, ...target };
}

type SelectionTarget = NonNullable<ReturnType<typeof frameSelected>>;

function placeSelection(target: SelectionTarget, panBy: (x: number, y: number) => void): void {
  const { card, x, y } = target;
  if (!card.isConnected) return;
  const rect = card.getBoundingClientRect();
  panBy(x - rect.left - rect.width / 2, y - rect.top - rect.height / 2);
}

export function useRelationalSelectionCenter(
  viewportRef: RefObject<HTMLDivElement>,
  panBy: (dx: number, dy: number) => void
) {
  const { autoFit, zoom, setZoom } = useRelationalLayout();
  const pending = useRef<SelectionTarget | null>(null);
  const centerSelection = () => {
    if (!viewportRef.current) return;
    const target = frameSelected(viewportRef.current, zoom);
    if (!target) return;
    autoFit.current = false;
    if (target.zoom === zoom) return placeSelection(target, panBy);
    pending.current = target;
    setZoom(target.zoom);
  };
  useLayoutEffect(() => {
    const target = pending.current;
    pending.current = null;
    if (target?.zoom === zoom) placeSelection(target, panBy);
  }, [panBy, zoom]);

  return centerSelection;
}
