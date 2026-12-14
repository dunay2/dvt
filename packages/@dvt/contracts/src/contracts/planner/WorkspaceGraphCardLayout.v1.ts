/** Default card footprint for graph authoring commands and interactive placement.
 * @baseline ADR-0064: layout coordinates remain separate from plan identity.
 * @decision Allocate a free row including room for ports and actions.
 * @consequence Existing user coordinates are inputs only.
 * @version 1.0.0
 */
import type { WorkspaceGraphAuthoringNodePosition as Position } from './WorkspaceGraphAuthoringDraft.v1.js';

export const WORKSPACE_GRAPH_CARD_PITCH = Object.freeze({ x: 448, y: 352 });

export function initialWorkspaceCardPosition(index: number): Position {
  const pitch = WORKSPACE_GRAPH_CARD_PITCH;
  return { x: (index % 3) * pitch.x, y: Math.floor(index / 3) * pitch.y };
}

export function vacantWorkspaceCardPosition(
  { x, y }: Position,
  occupied: readonly Position[]
): Position {
  const pitch = WORKSPACE_GRAPH_CARD_PITCH;
  const column = occupied
    .filter((card) => Math.abs(x - card.x) < pitch.x)
    .sort((a, b) => a.y - b.y);
  for (const card of column) {
    if (Math.abs(y - card.y) < pitch.y) y = card.y + pitch.y;
  }
  return { x, y };
}
