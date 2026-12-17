/** Allocate a new card in the active Canvas without rewriting user positions. */
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';

const column = 448;
const row = 272;

export function nextWorksheetCardPosition(
  draft: WorkspaceGraphAuthoringDraft,
  inputs: readonly string[] = []
) {
  const anchors = draft.nodeIds.map(
    (id, index) =>
      draft.nodePositions[id] ?? {
        x: (index % 3) * column,
        y: Math.floor(index / 3) * 224,
      }
  );
  const x = inputs.reduce(
    (left, id) => Math.max(left, (draft.nodePositions[id]?.x ?? 80) + column),
    80
  );
  const occupied = anchors
    .filter((card) => Math.abs(card.x - x) < column)
    .sort((a, b) => a.y - b.y);
  let y = 80;
  for (const card of occupied) {
    if (Math.abs(card.y - y) < row) y = card.y + row;
  }
  return { x, y };
}
