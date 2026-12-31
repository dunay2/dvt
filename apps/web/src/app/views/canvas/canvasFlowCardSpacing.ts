/** Position grouped nodes without writing their derived coordinates to the draft. */
import type { Node } from '@xyflow/react';
import { placeUnanchoredCanvasCards } from './canvasRelationalUnplacedCards';

function measuredCard(
  node: Node
): Array<{ node: Node; x: number; y: number; width: number; height: number }> {
  if (node.hidden) return [];
  const { width, height } = node.measured ?? {};
  if (!width || !height) return [];
  return [{ node, ...node.position, width, height }];
}

/** Reflow only grouped cards against measured neighbours, preserving the saved coordinates. */
export function spaceFlowInputCards(nodes: Node[]): Node[] {
  if (!nodes.some((node) => node.data.groupedSources)) return nodes;
  const cards = nodes.flatMap(measuredCard).sort((a, b) => a.y - b.y);
  const fixed = new Set(cards.filter((card) => !card.node.data.groupedSources));
  placeUnanchoredCanvasCards(cards, fixed);
  const moved = new Map<string, Node>();
  for (const { node, x, y } of cards) {
    if (y !== node.position.y) moved.set(node.id, { ...node, position: { x, y } });
  }
  return moved.size ? nodes.map((node) => moved.get(node.id) ?? node) : nodes;
}
