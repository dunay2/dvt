/** Center the selected operation after the measured zoom has committed. */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { useRelationalLayout } from './RelationalLayoutSession';
import { relationalSelectionFrame } from './relationalSelectionFrame';

export const SELECTED_RELATIONAL_NODE =
  '[data-slot="canvas-relational-tree-node"][aria-selected="true"]';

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
