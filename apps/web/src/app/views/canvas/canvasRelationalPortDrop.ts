/** Negotiate typed connection gestures and leave catalogue placement to the enclosing viewport. */
import type { DragEvent } from 'react';
import { consumeCanvasNodeInteraction } from '../../components/canvas/canvasNodeInteractionBoundary';
import {
  CANVAS_RELATIONAL_FIELD_DRAG_TYPE,
  CANVAS_RELATIONAL_RELATION_DRAG_TYPE,
  readCanvasRelationalFieldDrag,
  readCanvasRelationalRelationDrag,
  type CanvasRelationalFieldReference,
} from './canvasRelationalTreeDrag';

/** A connection port negotiates only its own payload; placement belongs to the viewport. */
export function canvasRelationalPortDropEffect(
  transfer: Pick<DataTransfer, 'types'>,
  fieldEffect?: 'copy' | 'none'
): 'link' | 'copy' | 'none' | undefined {
  if (transfer.types.includes(CANVAS_RELATIONAL_FIELD_DRAG_TYPE)) return fieldEffect;
  if (transfer.types.includes(CANVAS_RELATIONAL_RELATION_DRAG_TYPE)) return 'link';
  return undefined;
}

export function allowCanvasRelationalPortDrop(
  event: DragEvent,
  fieldEffect?: 'copy' | 'none'
): void {
  const effect = canvasRelationalPortDropEffect(event.dataTransfer, fieldEffect);
  if (effect == null) return;
  consumeCanvasNodeInteraction(event);
  event.dataTransfer.dropEffect = effect;
}

export function handleCanvasRelationalPortDrop(
  event: DragEvent,
  onRelation?: (relationId: string) => void,
  onField?: (reference: CanvasRelationalFieldReference) => void
): void {
  const effect = canvasRelationalPortDropEffect(
    event.dataTransfer,
    onField == null ? undefined : 'copy'
  );
  if (effect == null) return;
  consumeCanvasNodeInteraction(event);
  if (effect === 'link') {
    const id = readCanvasRelationalRelationDrag(event.dataTransfer);
    if (id != null) onRelation?.(id);
    return;
  }
  const field = readCanvasRelationalFieldDrag(event.dataTransfer);
  if (field != null) onField?.(field);
}
