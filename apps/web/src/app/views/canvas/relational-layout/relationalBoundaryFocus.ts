/** Keyboard navigation is local to the active graph, with no change to inspection or data. */
import type { KeyboardEvent } from 'react';
import { isCanvasElement } from '../../../components/canvas/canvasNodeInteractionBoundary';

export const outputCardSelector = '[data-slot="canvas-relational-tree-output-open"]';

const cardSelector = '[data-slot="canvas-relational-tree-node"]';

function boundary(event: KeyboardEvent): string | null {
  if ([event.altKey, event.ctrlKey, event.metaKey, event.shiftKey].includes(true)) return null;
  switch (event.key) {
    case 'End':
      return outputCardSelector;
    case 'Home':
      return cardSelector;
    default:
      return null;
  }
}

export function focusRelationalBoundary(event: KeyboardEvent<HTMLDivElement>): void {
  const selector = boundary(event);
  const { currentTarget, target } = event;
  if (!selector || !isCanvasElement(target)) return;
  if (!target.matches(cardSelector + ', ' + outputCardSelector)) return;
  if (!currentTarget.contains(target)) return;
  const destination = currentTarget.querySelector<HTMLButtonElement>(selector);
  if (!destination) return;
  event.preventDefault();
  event.stopPropagation();
  destination.focus({ preventScroll: true });
}

export const SELECTED_RELATIONAL_NODE = cardSelector + '[aria-selected="true"]';
