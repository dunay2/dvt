/** Share the initial card position between the project Canvas and its saved draft. */
import {
  initialWorkspaceCardPosition as initialCanvasNodePosition,
  vacantWorkspaceCardPosition,
} from '@dvt/contracts';
export { initialCanvasNodePosition };
import type { CanvasPosition } from '../../types/canvasPositions';
import type { CanvasNodePositions } from './canvasAuthoringRuntime.types';

/** Re-space only an untouched automatic grid. One custom coordinate keeps the whole layout. */
export function resolveCanvasGrid(
  ids: readonly string[],
  saved: CanvasNodePositions
): CanvasNodePositions {
  if (isLegacyGrid(ids, saved))
    return Object.fromEntries(ids.map((id, index) => [id, initialCanvasNodePosition(index)]));
  if (ids.every((id) => saved[id] != null)) return saved;
  const result = { ...saved };
  const occupied = ids.flatMap((id) => (saved[id] ? [saved[id]!] : []));
  ids.forEach((id, index) => {
    if (result[id]) return;
    const position = vacantWorkspaceCardPosition(initialCanvasNodePosition(index), occupied);
    result[id] = position;
    occupied.push(position);
  });
  return result;
}

function isLegacyGrid(ids: readonly string[], saved: CanvasNodePositions) {
  return (
    ids.length > 1 &&
    [
      { x: 250, y: 150 },
      { x: 448, y: 224 },
    ].some((step) =>
      ids.every(
        (id, index) =>
          saved[id]?.x === (index % 3) * step.x && saved[id]?.y === Math.floor(index / 3) * step.y
      )
    )
  );
}

export function readNewCanvasCardPositions(
  cards: readonly { id: string; position: CanvasPosition }[],
  saved: CanvasNodePositions
): CanvasNodePositions | undefined {
  const newCards = cards.filter(({ id }) => saved[id] == null);
  if (newCards.length === 0) return undefined;
  return Object.fromEntries(newCards.map(({ id, position }) => [id, position]));
}
