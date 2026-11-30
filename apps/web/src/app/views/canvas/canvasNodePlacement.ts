/** Share the initial card position between the project Canvas and its saved draft. */
import type { CanvasPosition } from '../../types/canvasPositions';
import type { CanvasNodePositions } from './canvasAuthoringRuntime.types';

export function initialCanvasNodePosition(index: number): CanvasPosition {
  return { x: (index % 3) * 250, y: Math.floor(index / 3) * 150 };
}

export function readNewCanvasCardPositions(
  cards: readonly { id: string; position: CanvasPosition }[],
  saved: CanvasNodePositions
): CanvasNodePositions | undefined {
  const newCards = cards.filter(({ id }) => saved[id] == null);
  if (newCards.length === 0) return undefined;
  return Object.fromEntries(newCards.map(({ id, position }) => [id, position]));
}
