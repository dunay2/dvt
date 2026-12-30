import { workspaceNodeDefinitionId, type WorkspaceGraphAuthoringDraft } from '@dvt/contracts';

import type { WorkspaceGraphSnapshot } from '../../ports/workspace';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { CanvasNodePositions } from './canvasAuthoringRuntime.types';
import { buildCanvasAuthoringDraft } from './canvasDraftAuthoring';
import type { CanvasDraftEdge, CanvasDraftSession } from './canvasDraftSession';
import type { CanvasAuthoringCanvasDocument } from './canvasDraftReadModel';
import { preserveProjectCanvasWorkspaces } from './canvasProjectCanvasLifecycle';
import { initialCanvasNodePosition } from './canvasNodePlacement';

export type CanvasDraftLifecycleCanonicalSnapshot = {
  canonicalNodeIds: string[];
  canonicalEdges: CanvasDraftEdge[];
};

export type CanvasDraftLifecycleGraphStrategy = {
  mapNodeToCanonical: (node: { id: string }) => { id: string } | null;
  mapEdgeToCanonical: (edge: { id: string }) => { sourceId: string; targetId: string } | null;
};

export function buildCanonicalSnapshotFromWorkspaceSnapshot(
  graphSnapshot: WorkspaceGraphSnapshot,
  graphStrategy: CanvasDraftLifecycleGraphStrategy
): CanvasDraftLifecycleCanonicalSnapshot {
  const canonicalNodeIds = [
    ...new Set(
      graphSnapshot.nodes.flatMap((node) => {
        const canonicalNode = graphStrategy.mapNodeToCanonical(node);
        return canonicalNode == null ? [] : [canonicalNode.id];
      })
    ),
  ];
  const canonicalNodeIdSet = new Set(canonicalNodeIds);
  const canonicalEdges: CanvasDraftEdge[] = [];
  const seenEdgeSignatures = new Set<string>();

  for (const edge of graphSnapshot.edges) {
    const canonicalEdge = graphStrategy.mapEdgeToCanonical(edge);
    const canProjectCanonicalEdge =
      canonicalEdge != null &&
      canonicalNodeIdSet.has(canonicalEdge.sourceId) &&
      canonicalNodeIdSet.has(canonicalEdge.targetId);
    if (!canProjectCanonicalEdge) {
      continue;
    }

    const signature = `${canonicalEdge.sourceId}::${canonicalEdge.targetId}`;
    if (seenEdgeSignatures.has(signature)) {
      continue;
    }

    seenEdgeSignatures.add(signature);
    canonicalEdges.push({
      sourceId: canonicalEdge.sourceId,
      targetId: canonicalEdge.targetId,
    });
  }

  return {
    canonicalNodeIds,
    canonicalEdges,
  };
}

export function buildCurrentDraftPayload(
  persistedNodePositions: CanvasNodePositions,
  draftSession: CanvasDraftSession,
  draftDocument: Readonly<{
    canvas: CanvasAuthoringCanvasDocument;
    baseline: WorkspaceGraphAuthoringDraft | null;
    newCardPositions?: CanvasNodePositions;
  }>,
  semanticGraph: Readonly<{
    canonicalNodes: readonly CanonicalNode[];
    canonicalEdges: readonly CanonicalEdge[];
  }>
): WorkspaceGraphAuthoringDraft {
  const { canvas: canvasDocument, baseline: baselineDraft } = draftDocument;
  const { canonicalNodes, canonicalEdges } = semanticGraph;
  const draftCanonicalNodes = projectDraftCanonicalNodes(draftSession, canonicalNodes);
  const knownCanonicalNodeIds = new Set(draftCanonicalNodes.map((node) => node.id));
  const visibleNodeIds = draftSession.workingSet.visibleNodeIds.filter((id) =>
    knownCanonicalNodeIds.has(id)
  );
  const placed = resolveDraftCardPlacements(
    visibleNodeIds,
    persistedNodePositions,
    draftSession,
    draftDocument.newCardPositions
  );
  const buildableNodeIds = [...placed.keys()];
  const visibleNodeIdSet = new Set(buildableNodeIds);

  const activeDraft = buildCanvasAuthoringDraft({
    canvas: {
      ...(canvasDocument.id == null ? {} : { id: canvasDocument.id }),
      kind: canvasDocument.kind,
      title: canvasDocument.title,
      ...(canvasDocument.environmentId == null
        ? {}
        : { environmentId: canvasDocument.environmentId }),
      ...(canvasDocument.publicationRequirements == null
        ? {}
        : { publicationRequirements: canvasDocument.publicationRequirements }),
      ...(canvasDocument.publicationStages == null
        ? {}
        : { publicationStages: canvasDocument.publicationStages }),
      ...(canvasDocument.defaultPermission == null
        ? {}
        : { defaultPermission: canvasDocument.defaultPermission }),
    },
    nodeIds: buildableNodeIds,
    nodePositions: Object.fromEntries(placed),
    visibleEdges: draftSession.workingSet.visibleEdges.filter(
      (edge) => visibleNodeIdSet.has(edge.sourceId) && visibleNodeIdSet.has(edge.targetId)
    ),
    canonicalNodes: draftCanonicalNodes,
    canonicalEdges,
  });

  return preserveProjectCanvasWorkspaces({
    currentDraft: activeDraft,
    baselineDraft,
  });
}

function resolveDraftCardPlacements(
  visibleNodeIds: readonly string[],
  persistedPositions: CanvasNodePositions,
  session: CanvasDraftSession,
  newCardPositions?: CanvasNodePositions
): Map<string, CanvasNodePositions[string]> {
  const previouslyPlaced = new Set(session.baseline.record?.draft.nodeIds);
  const placed = new Map<string, CanvasNodePositions[string]>();
  for (const [index, id] of visibleNodeIds.entries()) {
    const position = persistedPositions[id];
    if (position != null) placed.set(id, position);
    else if (session.localNodeCatalog?.[id] && !previouslyPlaced.has(id)) {
      placed.set(id, newCardPositions?.[id] ?? initialCanvasNodePosition(index));
    }
  }
  return placed;
}

function projectDraftCanonicalNodes(
  draftSession: CanvasDraftSession,
  canonicalNodes: readonly CanonicalNode[]
): CanonicalNode[] {
  return [
    ...new Map(
      [...canonicalNodes, ...Object.values(draftSession.localNodeCatalog ?? {})]
        .filter((node) => !draftSession.removedDefinitionIds?.includes(node.id))
        .map((node) => [node.id, node])
    ).values(),
  ];
}

function endpointKey({ sourceId, targetId }: CanvasDraftEdge): string {
  return JSON.stringify([sourceId, targetId]);
}

function projectsWorkingSetEdges(
  draft: WorkspaceGraphAuthoringDraft,
  session: CanvasDraftSession,
  visible: ReadonlySet<string>
): boolean {
  const required = new Set(session.workingSet.visibleEdges.map(endpointKey));
  const retained = new Set(
    [...(session.baseline.record?.draft.edges ?? []), ...(session.localDefinitionEdges ?? [])].map(
      endpointKey
    )
  );
  for (const edge of draft.edges) {
    const key = endpointKey(edge);
    const placed = visible.has(edge.sourceId) && visible.has(edge.targetId);
    if (placed ? !required.delete(key) : !retained.delete(key)) return false;
  }
  return required.size === 0;
}

export function isCurrentDraftProjectable(
  currentDraftPayload: WorkspaceGraphAuthoringDraft,
  draftSession: CanvasDraftSession
): boolean {
  const semanticNodeIds = new Set(currentDraftPayload.nodes.map((node) => node.id));
  const visibleNodeIds = new Set(draftSession.workingSet.visibleNodeIds);
  const referencedDefinitionIds = new Set(
    currentDraftPayload.nodes
      .filter((node) => visibleNodeIds.has(node.id))
      .map(workspaceNodeDefinitionId)
  );
  const registeredModelDefinitions = readRegisteredModelDefinitionIds(draftSession);
  return (
    currentDraftPayload.nodeIds.length === draftSession.workingSet.visibleNodeIds.length &&
    draftSession.workingSet.visibleNodeIds.every((nodeId) => semanticNodeIds.has(nodeId)) &&
    currentDraftPayload.nodes.every(
      (node) =>
        node.role === 'input' ||
        visibleNodeIds.has(node.id) ||
        referencedDefinitionIds.has(node.id) ||
        (isRegisteredModelDefinition(node) && registeredModelDefinitions.has(node.id))
    ) &&
    projectsWorkingSetEdges(currentDraftPayload, draftSession, visibleNodeIds)
  );
}

function readRegisteredModelDefinitionIds(draftSession: CanvasDraftSession): ReadonlySet<string> {
  return new Set(
    [
      ...Object.values(draftSession.localNodeCatalog ?? {}),
      ...(draftSession.baseline.record?.draft.nodes ?? []),
    ]
      .filter(isRegisteredModelDefinition)
      .map((node) => node.id)
  );
}

function isRegisteredModelDefinition(
  node: Pick<CanonicalNode, 'role' | 'definitionId' | 'sourceDefinitionId'>
): boolean {
  return node.role === 'transform' && workspaceNodeDefinitionId(node) == null;
}
