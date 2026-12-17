/** Share the initial card position between the project Canvas and its saved draft. */
import type { CanvasPosition } from '../../types/canvasPositions';
import type { CanvasNodePositions } from './canvasAuthoringRuntime.types';

export function initialCanvasNodePosition(index: number): CanvasPosition {
  // A collapsed card spans 24rem. Leave space for the handles and the next row.
  return { x: (index % 3) * 448, y: Math.floor(index / 3) * 224 };
}

/** Re-space only an untouched automatic grid. One custom coordinate keeps the whole layout. */
export function resolveCanvasGrid(
  ids: readonly string[],
  saved: CanvasNodePositions
): CanvasNodePositions {
  const automatic =
    ids.length > 1 &&
    ids.every((id, index) => {
      const position = saved[id];
      return position?.x === (index % 3) * 250 && position.y === Math.floor(index / 3) * 150;
    });
  return automatic
    ? Object.fromEntries(ids.map((id, index) => [id, initialCanvasNodePosition(index)]))
    : saved;
}

export function readNewCanvasCardPositions(
  cards: readonly { id: string; position: CanvasPosition }[],
  saved: CanvasNodePositions
): CanvasNodePositions | undefined {
  const newCards = cards.filter(({ id }) => saved[id] == null);
  if (newCards.length === 0) return undefined;
  return Object.fromEntries(newCards.map(({ id, position }) => [id, position]));
}
