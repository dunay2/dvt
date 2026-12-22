/** Compute output changes by emit slot without mutating the analyzed revision. */
import { DvtSemanticFieldNameV1Schema } from '@dvt/contracts';
import type { PresentedSlot } from './canvasWindowAlias';

type PublishedSlot = Readonly<{ slot: number; alias: string }>;
type Columns = readonly PublishedSlot[];
type Position = 'before' | 'after';

export function renameError(outputs: Columns, slot: number, alias: string) {
  if (!alias.trim()) return 'dvt_alias_required';
  if (!DvtSemanticFieldNameV1Schema.safeParse(alias).success) return 'dvt_semantic_field_invalid';
  return outputs.some((other) => other.slot !== slot && other.alias === alias)
    ? 'dvt_alias_duplicate'
    : null;
}

export function movePublishedSlot(
  outputs: Columns,
  source: number,
  target: number,
  position: Position
) {
  const moved = outputs.find((field) => field.slot === source);
  if (!moved) return null;
  const next = outputs.filter((field) => field !== moved);
  const index = next.findIndex((field) => field.slot === target);
  if (index < 0) return null;
  next.splice(position === 'after' ? index + 1 : index, 0, moved);
  return next;
}

export function setSlotInclusion(
  outputs: Columns,
  column: PublishedSlot,
  include: boolean,
  order: readonly number[]
) {
  const rest = outputs.filter((field) => field.slot !== column.slot);
  if (!include) return rest;
  return [...rest, column].sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
}

function rowPositions(rows: readonly PresentedSlot[], order: readonly number[] | null) {
  if (!order) return rows;
  const positions = new Map(order.map((slot, i) => [slot, i]));
  const position = (row: PresentedSlot) => positions.get(row.slot) ?? order.length;
  return [...rows].sort((a, b) => position(a) - position(b));
}

export function outputColumns(slots: readonly PresentedSlot[], order: readonly number[] | null) {
  const selected = slots
    .filter((field) => field.output != null)
    .sort((a, b) => a.output!.outputOrdinal - b.output!.outputOrdinal);
  const excluded = slots.filter((field) => field.output == null);
  const rows = rowPositions([...selected, ...excluded], order);
  const outputs = selected.map((field) => ({ slot: field.slot, alias: field.name }));
  const ids = selected.map((field) => field.output!.fieldId);
  return { selected, excluded, rows, outputs, ids };
}
