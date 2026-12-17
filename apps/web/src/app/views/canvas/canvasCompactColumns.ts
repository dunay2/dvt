/** Keep the same column offsets throughout a drag, without changing authored positions. */
import {
  CANVAS_RELATIONAL_OUTPUT_POSITION_ID as outputId,
  type CanvasRelationalTreeLayout as Layout,
  type CanvasRelationalTreePlacedNode as Node,
  type CardPosition,
} from './canvasRelationalTreeGeometry';
import { COLUMN_GAP, HORIZONTAL_PADDING } from './canvasRelationalTreeGeometryMetrics';

type Card = Readonly<{ id: string; x: number; width: number }>;

function idOf({ node }: Node) {
  return node.relationId ?? node.locator;
}

function releasedOffsets(layout: Layout, cards: Card[]) {
  const offsets = new Map<string, CardPosition>();
  let right = layout.origin.x + HORIZONTAL_PADDING;
  let shift = 0;
  for (const card of cards.sort((a, b) => a.x - b.x)) {
    const gap = card.x - right;
    const spacing = offsets.size === 0 ? 0 : COLUMN_GAP;
    if (gap > spacing && freedColumn(layout, right, card.x)) shift += gap - spacing;
    offsets.set(card.id, { x: 0 - shift, y: 0 });
    right = Math.max(right, card.x + card.width);
  }
  return offsets;
}

function freedColumn(layout: Layout, start: number, end: number) {
  return layout.nodes.some((node) => node.x >= start && node.x + node.width <= end);
}

function columnFrame(layout: Layout, visible: readonly Node[], previous: Layout['expansionFrame']) {
  const cards: Card[] = visible.map((card) => ({ id: idOf(card), x: card.x, width: card.width }));
  if (layout.output) cards.push({ id: outputId, ...layout.output });
  const key = JSON.stringify([
    'compact',
    layout.expansionFrame?.key,
    cards.map((card) => [card.id, card.width]),
  ]);
  if (previous?.key === key) return previous;
  const offsets = releasedOffsets(layout, cards);
  for (const [id, delta] of layout.expansionFrame?.offsets ?? []) {
    offsets.set(id, { x: delta.x + (offsets.get(id)?.x ?? 0), y: delta.y });
  }
  return { key, offsets };
}

export function collapseColumns(
  layout: Layout,
  visible: readonly Node[],
  previous?: Layout['expansionFrame']
) {
  const expansionFrame = columnFrame(layout, visible, previous);
  function translate<T extends CardPosition>(card: T, id: string): T {
    const detail = layout.expansionFrame?.offsets.get(id)?.x ?? 0;
    return { ...card, x: card.x + expansionFrame.offsets.get(id)!.x - detail };
  }
  return {
    nodes: visible.map((card) => translate(card, idOf(card))),
    output: layout.output && translate(layout.output, outputId),
    expansionFrame,
  };
}
