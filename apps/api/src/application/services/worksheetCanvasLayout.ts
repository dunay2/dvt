/** Allocate a new card in the active Canvas without rewriting user positions. */
import {
  WORKSPACE_GRAPH_CARD_PITCH,
  initialWorkspaceCardPosition,
  vacantWorkspaceCardPosition,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';

const { x: column } = WORKSPACE_GRAPH_CARD_PITCH;

export function nextWorksheetCardPosition(
  draft: WorkspaceGraphAuthoringDraft,
  inputs: readonly string[] = []
) {
  const anchors = draft.nodeIds.map(
    (id, index) => draft.nodePositions[id] ?? initialWorkspaceCardPosition(index)
  );
  const x = inputs.reduce(
    (left, id) => Math.max(left, (draft.nodePositions[id]?.x ?? 80) + column),
    80
  );
  return vacantWorkspaceCardPosition({ x, y: 80 }, anchors);
}
