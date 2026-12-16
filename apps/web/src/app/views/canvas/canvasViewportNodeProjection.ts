/** Project canonical cards while preserving active drag geometry and disclosure state. */
import type { Node } from '@xyflow/react';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasDraftEdge } from './canvasDraftSession';
import type { CanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth.contract';
import { mapCanonicalNodeToCanvasNode } from './canvasNodeMapper';
import { reconcileDbtModelConnectedOrigin } from './canvasDbtAuthoringModel';
import type { buildCanvasConnectionCompatibilityByNodeId } from './canvasConnectionCompatibilityPresenter';

type VisibleViewportEdge = CanvasDraftEdge;
type PersistedNodePositions = Record<string, { x: number; y: number }>;

export function resolveVisibleCanonicalNodes(
  visibleNodeIds: readonly string[],
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>
): CanonicalNode[] {
  return visibleNodeIds
    .map((nodeId) => canonicalNodesById.get(nodeId))
    .filter((node): node is CanonicalNode => node != null);
}

export function projectViewportNodes(args: {
  visibleNodeIds: readonly string[];
  visibleEdges: readonly VisibleViewportEdge[];
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  columnLevelLineageEnabled: boolean;
  persistedNodePositions: PersistedNodePositions;
  frozenNodeIds: ReadonlySet<string>;
  portCompatibilityByNodeId: ReturnType<typeof buildCanvasConnectionCompatibilityByNodeId>;
  locale: string;
  presentationByNodeId: ReadonlyMap<string, CanvasNodePresentationTruth>;
}): Node[] {
  const {
    visibleNodeIds,
    visibleEdges,
    canonicalNodesById,
    columnLevelLineageEnabled,
    persistedNodePositions,
    frozenNodeIds,
    portCompatibilityByNodeId,
    locale,
  } = args;

  const visibleCanonicalNodes = resolveVisibleCanonicalNodes(visibleNodeIds, canonicalNodesById);

  return visibleCanonicalNodes.map((canonicalNode, index) => {
    const presentedCanonicalNode = reconcileDbtModelConnectedOrigin({
      node: canonicalNode,
      nodes: visibleCanonicalNodes,
      edges: visibleEdges,
    });
    const projected = mapCanonicalNodeToCanvasNode({
      canonicalNode: presentedCanonicalNode,
      index,
      showColumns: columnLevelLineageEnabled,
      portCompatibility: portCompatibilityByNodeId.get(canonicalNode.id),
      frozen: frozenNodeIds.has(canonicalNode.id),
      presentationTruth: args.presentationByNodeId.get(canonicalNode.id),
      persistedPosition: persistedNodePositions[canonicalNode.id],
      locale,
    });
    return { ...projected, data: { ...projected.data, columnDisclosureExpanded: false } };
  });
}

function resolveCardPosition(node: Node, live: Node, previous: PersistedNodePositions) {
  const before = previous[node.id];
  const moved = before?.x !== node.position.x || before?.y !== node.position.y;
  return moved && !live.dragging ? node.position : live.position;
}

// Carry interaction state only within the same document. Changes to the saved
// layout win over local coordinates once the drag has ended.
export function reconcileViewportNodes(
  incoming: Node[],
  current: Node[],
  previousPositions: PersistedNodePositions
): Node[] {
  const local = new Map(current.map((node) => [node.id, node]));
  return incoming.map((node) => {
    const live = local.get(node.id);
    if (!live) return node;
    return {
      ...node,
      position: resolveCardPosition(node, live, previousPositions),
      ...(live.measured == null ? {} : { measured: live.measured }),
      ...(live.selected == null ? {} : { selected: live.selected }),
      ...(live.dragging == null ? {} : { dragging: live.dragging }),
      data: {
        ...node.data,
        columnDisclosureExpanded: live.data.columnDisclosureExpanded === true,
        columnView: live.data.columnView,
      },
    };
  });
}
