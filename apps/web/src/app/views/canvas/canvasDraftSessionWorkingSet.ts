/** Owned concern: mutate explicit Canvas placement and source definitions without coupling registration to placement. */
import type { CanonicalNode } from '../../types/canonical';
import { workspaceNodeDefinitionId } from '@dvt/contracts';
import { projectAuthoringNodeToCanonical } from '../../services/workspace/workspaceGraphDraftProjection';
import type {
  CanvasDraftEdge,
  CanvasDraftSession,
  CanvasDraftWorkingSet,
  CanonicalSnapshotArgs,
} from './canvasDraftSession.types';
import { canvasDraftEdgeExecutionGate } from './canvasDraftEdgeExecutionGate';
import { canvasDraftWorkingSetModel } from './canvasDraftWorkingSetModel';
import {
  removeEmptyCanvasModelDefinition,
  restoreCanvasDefinition,
} from './canvasDraftDefinitionRemoval';
const { arraysEqual, buildVisibleEdges } = canvasDraftWorkingSetModel;
export const EMPTY_WORKING_SET: CanvasDraftWorkingSet = {
  visibleNodeIds: [],
  visibleEdges: [],
  pendingExplicitNodeIds: [],
};
function withWorkingSet(
  session: CanvasDraftSession,
  workingSet: CanvasDraftWorkingSet
): CanvasDraftSession {
  if (canvasDraftWorkingSetModel.equals(session.workingSet, workingSet)) {
    return session;
  }
  return { ...session, workingSet };
}

function readLocalNodeCatalog(session: CanvasDraftSession): Record<string, CanonicalNode> {
  return session.localNodeCatalog ?? {};
}

function withLocalNodeCatalog(
  session: CanvasDraftSession,
  localNodeCatalog: Record<string, CanonicalNode>
): CanvasDraftSession {
  const nextNodeIds = Object.keys(localNodeCatalog);
  if (nextNodeIds.length === 0) {
    if (session.localNodeCatalog === undefined) {
      return session;
    }

    return {
      ...session,
      localNodeCatalog: undefined,
    };
  }

  const currentNodeIds = Object.keys(readLocalNodeCatalog(session));
  const catalogUnchanged =
    arraysEqual(currentNodeIds, nextNodeIds) &&
    currentNodeIds.every(
      (nodeId) => readLocalNodeCatalog(session)[nodeId] === localNodeCatalog[nodeId]
    );
  if (catalogUnchanged) {
    return session;
  }

  return {
    ...session,
    localNodeCatalog,
  };
}
function reconcileSnapshot(
  session: CanvasDraftSession,
  snapshot: CanonicalSnapshotArgs
): CanvasDraftSession {
  const reconciledSession = withWorkingSet(
    session,
    canvasDraftWorkingSetModel.reconcileSnapshot(session.workingSet, snapshot)
  );
  const currentLocalNodeCatalog = readLocalNodeCatalog(reconciledSession);
  const retainedLocalNodeIds = new Set([
    ...reconciledSession.workingSet.visibleNodeIds,
    ...reconciledSession.workingSet.pendingExplicitNodeIds,
    ...Object.values(currentLocalNodeCatalog)
      .filter((node) => isRegisteredDefinition(node) && snapshot.canonicalNodeIds.includes(node.id))
      .map((node) => node.id),
  ]);
  const nextLocalNodeCatalog = Object.fromEntries(
    Object.entries(currentLocalNodeCatalog).filter(([nodeId]) => retainedLocalNodeIds.has(nodeId))
  );

  return withLocalNodeCatalog(reconciledSession, nextLocalNodeCatalog);
}
function addExplicitNode(
  session: CanvasDraftSession,
  canonicalNode: CanonicalNode
): CanvasDraftSession {
  if (explicitNodeAlreadyTracked(session, canonicalNode)) {
    return session;
  }

  return upsertNode(session, canonicalNode);
}

function upsertNode(session: CanvasDraftSession, canonicalNode: CanonicalNode): CanvasDraftSession {
  const nodeId = canonicalNode.id;
  const nextVisibleNodeIds = session.workingSet.visibleNodeIds.includes(nodeId)
    ? session.workingSet.visibleNodeIds
    : [...session.workingSet.visibleNodeIds, nodeId];
  const nextPendingNodeIds = session.workingSet.pendingExplicitNodeIds.filter(
    (pendingNodeId) => pendingNodeId !== nodeId
  );
  const nextSession = withWorkingSet(session, {
    ...session.workingSet,
    visibleNodeIds: nextVisibleNodeIds,
    pendingExplicitNodeIds: nextPendingNodeIds,
  });

  return updateNodeDefinition(restoreCanvasDefinition(nextSession, nodeId), canonicalNode);
}

function referencedDefinition(
  session: CanvasDraftSession,
  catalog: Record<string, CanonicalNode>,
  definitionId: string | undefined
) {
  const savedDefinition =
    definitionId == null
      ? undefined
      : session.baseline.record?.draft.nodes.find((candidate) => candidate.id === definitionId);
  const definition =
    definitionId == null
      ? undefined
      : (catalog[definitionId] ??
        (savedDefinition == null ? undefined : projectAuthoringNodeToCanonical(savedDefinition)));
  return definition;
}

function updateNodeDefinition(
  session: CanvasDraftSession,
  node: CanonicalNode
): CanvasDraftSession {
  const catalog = readLocalNodeCatalog(session);
  // The projected table and read bindings of an instance must never move into the shared model.
  if (node.instanceSource || node.instancePublication)
    return withLocalNodeCatalog(session, { ...catalog, [node.id]: node });
  const definitionId = workspaceNodeDefinitionId(node);
  const definition = referencedDefinition(session, catalog, definitionId);
  return withLocalNodeCatalog(session, {
    ...catalog,
    ...(definition == null
      ? {}
      : {
          [definition.id]:
            definition.metadata === node.metadata && definition.path === node.path
              ? definition
              : { ...definition, metadata: node.metadata, path: node.path },
        }),
    [node.id]: node,
  });
}

function explicitNodeAlreadyTracked(
  session: CanvasDraftSession,
  canonicalNode: CanonicalNode
): boolean {
  const nodeId = canonicalNode.id;

  return (
    session.workingSet.visibleNodeIds.includes(nodeId) &&
    !session.workingSet.pendingExplicitNodeIds.includes(nodeId) &&
    readLocalNodeCatalog(session)[nodeId] === canonicalNode
  );
}
function removeNode(session: CanvasDraftSession, nodeId: string): CanvasDraftSession {
  const removed =
    readLocalNodeCatalog(session)[nodeId] ??
    session.baseline.record?.draft.nodes.find((node) => node.id === nodeId);
  const isDefinition = isRegisteredDefinition(removed);
  const nextSession = withWorkingSet(session, {
    visibleNodeIds: session.workingSet.visibleNodeIds.filter(
      (visibleNodeId) => visibleNodeId !== nodeId
    ),
    visibleEdges: session.workingSet.visibleEdges.filter(
      (edge) => edge.sourceId !== nodeId && edge.targetId !== nodeId
    ),
    pendingExplicitNodeIds: session.workingSet.pendingExplicitNodeIds.filter(
      (pendingNodeId) => pendingNodeId !== nodeId
    ),
  });
  const { [nodeId]: _removedNode, ...nextLocalNodeCatalog } = readLocalNodeCatalog(nextSession);
  const localDefinitionEdges = retainRemovedDefinitionEdges(session, nodeId, isDefinition);
  const result =
    localDefinitionEdges.length > 0 || session.localDefinitionEdges != null
      ? { ...nextSession, localDefinitionEdges }
      : nextSession;
  const retained = isDefinition ? result : withLocalNodeCatalog(result, nextLocalNodeCatalog);
  const definitionId = removed == null ? nodeId : (workspaceNodeDefinitionId(removed) ?? nodeId);
  if (retained.workingSet.visibleNodeIds.includes(definitionId)) return retained;
  return removeEmptyCanvasModelDefinition(retained, definitionId);
}

function retainRemovedDefinitionEdges(
  session: CanvasDraftSession,
  nodeId: string,
  isDefinition: boolean
): CanvasDraftEdge[] {
  const retainedEdges = isDefinition
    ? [
        ...(session.localDefinitionEdges ?? []),
        ...session.workingSet.visibleEdges.filter(
          (edge) => edge.sourceId === nodeId || edge.targetId === nodeId
        ),
      ]
    : (session.localDefinitionEdges ?? []).filter(
        (edge) => edge.sourceId !== nodeId && edge.targetId !== nodeId
      );
  return [
    ...new Map(retainedEdges.map((edge) => [`${edge.sourceId}::${edge.targetId}`, edge])).values(),
  ];
}

function isRegisteredDefinition(
  node: Pick<CanonicalNode, 'role' | 'definitionId' | 'sourceDefinitionId'> | undefined
): boolean {
  if (node == null) return false;
  return (
    (node.role === 'input' || node.role === 'transform') && workspaceNodeDefinitionId(node) == null
  );
}
function replaceEdges(session: CanvasDraftSession, edges: CanvasDraftEdge[]): CanvasDraftSession {
  return withWorkingSet(session, {
    ...session.workingSet,
    visibleEdges: buildVisibleEdges(
      canvasDraftEdgeExecutionGate.preserveOnReplacement(session.workingSet.visibleEdges, edges),
      session.workingSet.visibleNodeIds
    ),
  });
}
function setEdgeExecutionGate(
  session: CanvasDraftSession,
  command: Parameters<typeof canvasDraftEdgeExecutionGate.applyCommand>[1]
): CanvasDraftSession {
  const visibleEdges = canvasDraftEdgeExecutionGate.applyCommand(
    session.workingSet.visibleEdges,
    command
  );
  return visibleEdges != null
    ? withWorkingSet(session, { ...session.workingSet, visibleEdges })
    : session;
}
// Working-set policy owns aggregate mutation over visible scope and pending nodes.
export const canvasDraftSessionWorkingSet = {
  buildCanonical: canvasDraftWorkingSetModel.buildCanonical,
  buildFromDraft: canvasDraftWorkingSetModel.buildFromDraft,
  equals: canvasDraftWorkingSetModel.equals,
  reconcileSnapshot,
  addExplicitNode,
  upsertNode,
  updateNodeDefinition,
  removeNode,
  replaceEdges,
  setEdgeExecutionGate,
} as const;
