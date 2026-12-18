/** Owned concern: translate card gestures to local positions and report successful drops. */
import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { useContext } from 'react';
import { CanvasConnectionIntent } from '../canvasConnectionIntent';
import type { CardPosition } from '../canvasRelationalTreeGeometry';
import { consumeCanvasDragClick } from '../canvasViewportInteraction';
import {
  projectAuthoredCardPositions,
  type RelationalMovableCard,
} from '../projectCanvasRelationalMovableCards';
import { acceptRelationalCardDrop, relationalCardKeyboardOffset } from './relationalCardGesture';
import type { useRelationalCardPlacement } from './useRelationalCardPlacement';

type Drag = {
  id: string;
  pointerId: number;
  target: HTMLElement;
  origin: CardPosition;
  pointer: CardPosition;
  zoom: number;
  moved: boolean;
};

type CardMovementOptions = Readonly<{
  onManualLayout?: () => void;
  onDrop?: (producerId: string, targetId: string) => boolean;
}>;

export function useRelationalCardMovement(
  cards: readonly RelationalMovableCard[],
  zoom: number,
  placement: Pick<
    ReturnType<typeof useRelationalCardPlacement>,
    'setPosition' | 'previewPosition' | 'finishMovement'
  >,
  { onManualLayout, onDrop }: CardMovementOptions = {}
) {
  const insert = useContext(CanvasConnectionIntent);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const setPosition = (id: string, position: CardPosition, provisional = false) => {
    const visiblePositions = projectAuthoredCardPositions(cards, id, position);
    const update = provisional ? placement.previewPosition : placement.setPosition;
    update(id, visiblePositions.get(id)!, visiblePositions);
  };
  const locate = (target: EventTarget) => {
    const element = (target as Element).closest<HTMLElement>('[data-relational-card-id]');
    const card = cards.find((item) => item.id === element?.dataset.relationalCardId);
    return element != null && card != null ? { element, card } : null;
  };
  const finish = (cancel: boolean) => {
    const current = drag.current;
    if (current == null) return;
    drag.current = null;
    delete current.target.dataset.dragging;
    suppressClick.current = current.moved;
    if (current.moved) placement.finishMovement(cancel);
    if (current.target.hasPointerCapture(current.pointerId))
      current.target.releasePointerCapture(current.pointerId);
  };
  const cancelOnUnmount = useRef(finish);
  cancelOnUnmount.current = finish;
  useEffect(() => () => cancelOnUnmount.current(true), []);
  const cancelPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === event.pointerId) finish(true);
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || drag.current != null) return;
      suppressClick.current = false;
      const hit = locate(event.target);
      if (hit == null) return;
      event.stopPropagation();
      hit.element.setPointerCapture(event.pointerId);
      drag.current = {
        id: hit.card.id,
        pointerId: event.pointerId,
        target: hit.element,
        origin: { x: hit.card.x, y: hit.card.y },
        pointer: { x: event.clientX, y: event.clientY },
        zoom,
        moved: false,
      };
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      const current = drag.current;
      if (current == null || current.pointerId !== event.pointerId) return;
      const dx = event.clientX - current.pointer.x;
      const dy = event.clientY - current.pointer.y;
      if (!current.moved && Math.hypot(dx, dy) < 4) return;
      event.preventDefault();
      event.stopPropagation();
      current.target.dataset.dragging = 'true';
      setPosition(
        current.id,
        {
          x: current.origin.x + dx / current.zoom,
          y: current.origin.y + dy / current.zoom,
        },
        true
      );
      if (!current.moved) onManualLayout?.();
      current.moved = true;
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
      const current = drag.current;
      if (current?.pointerId !== event.pointerId) return;
      finish(acceptRelationalCardDrop(event, current, onDrop, insert));
    },
    onPointerCancel: cancelPointer,
    onLostPointerCapture: cancelPointer,
    onClickCapture: (event: MouseEvent<HTMLDivElement>) => {
      consumeCanvasDragClick(
        event,
        suppressClick,
        event.currentTarget.contains(event.target as Node) &&
          locate(event.target)?.element === event.target
      );
    },
    onKeyDownCapture: (event: KeyboardEvent<HTMLDivElement>) => {
      suppressClick.current = false;
      if (drag.current != null) {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          finish(true);
        }
        return;
      }
      const offset = relationalCardKeyboardOffset(event);
      if (offset == null) return;
      const hit = locate(event.target);
      if (hit == null) return;
      event.preventDefault();
      event.stopPropagation();
      onManualLayout?.();
      setPosition(hit.card.id, {
        x: hit.card.x + offset.x,
        y: hit.card.y + offset.y,
      });
    },
  };
}
