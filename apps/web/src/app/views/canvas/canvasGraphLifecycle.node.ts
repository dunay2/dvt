/** Owned concern: own Canvas node lifecycle transitions and local React Flow node-change application. */

import { effectivePublicationRequirements } from '@dvt/contracts';
import { applyNodeChanges, type Node, type NodeChange } from '@xyflow/react';

import { canvasDraftSession, type CanvasDraftSession } from './canvasDraftSession';
import { canvasGraphLifecycleEdge } from './canvasGraphLifecycle.edge';
import type {
  CanvasGraphLifecycleNodeApi,
  CanvasGraphLifecycleNodeRemovalResult,
  CanvasGraphLifecycleState,
} from './canvasGraphLifecycle.types';
import type { CanonicalNode } from '../../types/canonical';

type RemovalScope = Parameters<CanvasGraphLifecycleNodeApi['beforeDelete']>[0];

function removesRequiredPublication(
  rules: RemovalScope,
  visible: readonly string[],
  removed: readonly string[]
): boolean {
  if (!rules) return false;
  const remaining = new Set(visible);
  const removedIds = new Set(removed);
  return rules.some(
    (rule) =>
      remaining.has(rule.publicationId) &&
      !removedIds.has(rule.publicationId) &&
      rule.requires.some((id) => removedIds.has(id))
  );
}

function canRemove(session: CanvasDraftSession, removed: readonly string[]): boolean {
  return !removesRequiredPublication(
    effectivePublicationRequirements(session.baseline.record?.draft.canvas),
    session.workingSet.visibleNodeIds,
    removed
  );
}

function beforeDelete(
  rules: RemovalScope,
  visible: readonly Node[]
): ReturnType<CanvasGraphLifecycleNodeApi['beforeDelete']> {
  if (!rules) return undefined;
  return ({ nodes }) =>
    Promise.resolve(
      !removesRequiredPublication(
        rules,
        visible.map((node) => node.id),
        nodes.map((node) => node.id)
      )
    );
}

function applyNodeRemovalState(
  state: CanvasGraphLifecycleState,
  removedNodeIds: string[],
  nextNodes: Node[]
): CanvasGraphLifecycleState {
  const removedNodeIdSet = new Set(removedNodeIds);
  const nextEdges = state.edges.filter(
    (edge) => !removedNodeIdSet.has(edge.source) && !removedNodeIdSet.has(edge.target)
  );

  let nextDraftSession = state.draftSession;
  for (const nodeId of removedNodeIds) {
    nextDraftSession = canvasDraftSession.workingSet.removeNode(nextDraftSession, nodeId);
  }
  nextDraftSession = canvasGraphLifecycleEdge.replaceVisible(nextDraftSession, nextEdges);

  return {
    nodes: nextNodes,
    edges: nextEdges,
    selectedNodeIds: state.selectedNodeIds.filter(
      (selectedNodeId) => !removedNodeIdSet.has(selectedNodeId)
    ),
    inspectorNodeId:
      state.inspectorNodeId != null && removedNodeIdSet.has(state.inspectorNodeId)
        ? null
        : state.inspectorNodeId,
    draftSession: nextDraftSession,
  };
}

function remove(
  state: CanvasGraphLifecycleState,
  nodeId: string
): CanvasGraphLifecycleNodeRemovalResult {
  const nodeToRemove = state.nodes.find((node) => node.id === nodeId);
  if (!nodeToRemove || !canRemove(state.draftSession, [nodeId])) return { outcome: 'noop', state };
  return {
    outcome: 'removed',
    removedNodeName: String(nodeToRemove.data?.name ?? nodeId),
    state: applyNodeRemovalState(
      state,
      [nodeId],
      state.nodes.filter((node) => node.id !== nodeId)
    ),
  };
}

function applyChanges(
  state: CanvasGraphLifecycleState,
  changes: NodeChange[]
): CanvasGraphLifecycleState {
  const nextNodes = applyLocalChanges(state.nodes, changes);
  const nextNodeIds = new Set(nextNodes.map((node) => node.id));
  const removedNodeIds = state.nodes
    .map((node) => node.id)
    .filter((nodeId) => !nextNodeIds.has(nodeId));

  if (removedNodeIds.length === 0) {
    if (nextNodes === state.nodes) {
      return state;
    }

    return {
      ...state,
      nodes: nextNodes,
    };
  }

  if (!canRemove(state.draftSession, removedNodeIds)) return state;
  return applyNodeRemovalState(state, removedNodeIds, nextNodes);
}

function applyLocalChanges(nodes: Node[], changes: NodeChange[]): Node[] {
  return applyNodeChanges<Node>(changes, nodes);
}

function admitExplicit(
  draftSession: CanvasDraftSession,
  canonicalNode: CanonicalNode
): CanvasDraftSession {
  return canvasDraftSession.workingSet.addExplicitNode(draftSession, canonicalNode);
}

export const canvasGraphLifecycleNode: CanvasGraphLifecycleNodeApi = {
  beforeDelete,
  applyLocalChanges,
  applyChanges,
  remove,
  admitExplicit,
};
