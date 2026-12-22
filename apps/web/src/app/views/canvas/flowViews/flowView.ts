/** Adapt React Flow coordinates to the portable view contract. */
import { FlowViewV1Schema, type FlowView, type FlowPresentation } from '@dvt/contracts';
import type { Node, NodePositionChange } from '@xyflow/react';
import type { WorkspaceFileVersionScope } from '../../../ports/workspace';

export function encodeFlowView(
  { tenantId, projectId, environmentId }: WorkspaceFileVersionScope,
  view: FlowPresentation,
  nodes: readonly Node[]
): string {
  const positions = nodes
    .map(({ id, position: { x, y } }) => ({ id, x, y }))
    .sort((a, b) => a.id.localeCompare(b.id, 'en'));
  const parsed = FlowViewV1Schema.parse({
    ...view,
    version: 1,
    scope: { tenantId, projectId, environmentId },
    positions,
  });
  return JSON.stringify(parsed, null, 2) + '\n';
}

export function restorePositions(view: FlowView, nodes: readonly Node[]): NodePositionChange[] {
  const visible = new Set(nodes.map((node) => node.id));
  return view.positions
    .filter((row) => visible.has(row.id))
    .map(({ id, x, y }) => ({ id, type: 'position', position: { x, y } }));
}
