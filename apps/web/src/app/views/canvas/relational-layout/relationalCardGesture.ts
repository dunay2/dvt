/** Interpret the active card gesture in the viewport. */
import { readConnectionDrop, type CanvasConnectionIntent } from '../canvasConnectionIntent';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { CardPosition } from '../canvasRelationalTreeGeometry';

const directions = new Map<string, CardPosition>([
  ['ArrowLeft', { x: -1, y: 0 }],
  ['ArrowRight', { x: 1, y: 0 }],
  ['ArrowUp', { x: 0, y: -1 }],
  ['ArrowDown', { x: 0, y: 1 }],
]);

export function relationalCardKeyboardOffset(
  event: KeyboardEvent<HTMLDivElement>
): CardPosition | undefined {
  if (!event.altKey) return undefined;
  const direction = directions.get(event.key);
  if (direction == null) return undefined;
  const step = event.shiftKey ? 40 : 10;
  return { x: direction.x * step, y: direction.y * step };
}

type HeldCard = Readonly<{ id: string; moved: boolean }>;

export function acceptRelationalCardDrop(
  event: PointerEvent<HTMLDivElement>,
  held: HeldCard,
  onDrop?: (producerId: string, targetId: string) => boolean,
  insert?: React.ContextType<typeof CanvasConnectionIntent>
): boolean {
  if (!held.moved) return false;
  if (insert) {
    const edge = readConnectionDrop(event.currentTarget, event.clientX, event.clientY);
    if (edge && insert(edge, held.id)) return true;
  }
  return onDrop ? dropOnCard(event, held, onDrop) : false;
}
function dropOnCard(
  event: PointerEvent<HTMLDivElement>,
  held: HeldCard,
  onDrop: (producerId: string, targetId: string) => boolean
) {
  const surface = event.currentTarget;
  const target = surface.ownerDocument
    .elementsFromPoint(event.clientX, event.clientY)
    .map((element) =>
      element.closest<HTMLElement>('[data-relational-card-id], [data-relational-card-drop-id]')
    )
    .filter((element): element is HTMLElement => element != null && surface.contains(element))
    .map((element) => element.dataset.relationalCardId ?? element.dataset.relationalCardDropId)
    .find((id) => id != null && id !== held.id);
  return target != null && onDrop(held.id, target);
}
