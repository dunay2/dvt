/** Owned concern: compose semantic authoring truth from protected draft semantics and explicit route-local additions. */
import { resolvePostgresWorkspaceNodeInstances } from '@dvt/postgres-projection';
import type { CanvasAuthoringSemanticGraph } from '../../services/workspace/workspaceGraphDraftProjection';
import {
  workspaceNodeDefinitionId,
  withWorkspaceGraphAuthoringEdgeExecutionGate,
} from '@dvt/contracts';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { CanvasDraftEdge } from './canvasDraftSession.types';

type CanvasAuthoringVisibleEdge = CanvasDraftEdge;
type CanvasAuthoringEdgeRef = Pick<CanvasAuthoringVisibleEdge, 'sourceId' | 'targetId'>;

type BuildCanvasAuthoringGraphProjectionArgs = {
  visibleNodeIds: readonly string[];
  visibleEdges: readonly CanvasAuthoringVisibleEdge[];
  draftSemanticGraph: CanvasAuthoringSemanticGraph | null;
  localCanonicalNodes: readonly CanonicalNode[];
  localDefinitionEdges?: readonly CanvasDraftEdge[];
};

export type CanvasAuthoringGraphProjection = {
  canonicalNodes: CanonicalNode[];
  canonicalEdges: CanonicalEdge[];
  canonicalNodesById: Map<string, CanonicalNode>;
  canonicalEdgeIdBySignature: Map<string, string>;
  canonicalEdgeBySignature: Map<string, CanonicalEdge>;
};

function buildVisibleEdgeId(edge: CanvasAuthoringEdgeRef): string {
  return `draft_edge_${edge.sourceId}_${edge.targetId}`;
}

function edgeSignature(edge: CanvasAuthoringEdgeRef): string {
  return `${edge.sourceId}::${edge.targetId}`;
}

function mergeDraftSemanticNodes(args: {
  draftSemanticGraph: CanvasAuthoringSemanticGraph | null;
  localCanonicalNodes: readonly CanonicalNode[];
  scopedNodeIds: readonly string[];
}): CanonicalNode[] {
  const { draftSemanticGraph, localCanonicalNodes, scopedNodeIds } = args;
  const scopedNodeIdSet = new Set(scopedNodeIds);
  const mergedNodes = indexScopedDraftSemanticNodes({
    draftSemanticGraph,
    scopedNodeIdSet,
  });

  overlayRouteLocalNodes({
    mergedNodes,
    localCanonicalNodes,
    scopedNodeIds,
  });

  return resolvePostgresWorkspaceNodeInstances(
    selectScopedMergedNodes({ mergedNodes, scopedNodeIds })
  );
}

function indexScopedDraftSemanticNodes(args: {
  draftSemanticGraph: CanvasAuthoringSemanticGraph | null;
  scopedNodeIdSet: ReadonlySet<string>;
}): Map<string, CanonicalNode> {
  const { draftSemanticGraph, scopedNodeIdSet } = args;
  const nodesById = new Map<string, CanonicalNode>();

  for (const node of draftSemanticGraph?.canonicalNodes ?? []) {
    if (scopedNodeIdSet.has(node.id)) {
      nodesById.set(node.id, node);
    }
  }

  return nodesById;
}

function overlayRouteLocalNodes(args: {
  mergedNodes: Map<string, CanonicalNode>;
  localCanonicalNodes: readonly CanonicalNode[];
  scopedNodeIds: readonly string[];
}): void {
  const { mergedNodes, localCanonicalNodes, scopedNodeIds } = args;
  const localNodesById = new Map(localCanonicalNodes.map((node) => [node.id, node]));

  for (const nodeId of scopedNodeIds) {
    const localNode = localNodesById.get(nodeId);
    if (localNode != null) {
      mergedNodes.set(nodeId, localNode);
    }
  }
}

function selectScopedMergedNodes(args: {
  mergedNodes: ReadonlyMap<string, CanonicalNode>;
  scopedNodeIds: readonly string[];
}): CanonicalNode[] {
  const { mergedNodes, scopedNodeIds } = args;

  return scopedNodeIds
    .map((nodeId) => mergedNodes.get(nodeId))
    .filter((node): node is CanonicalNode => node != null);
}

function hasKnownCanvasAuthoringEdgeNodes(args: {
  edge: CanvasAuthoringEdgeRef;
  knownNodeIds: ReadonlySet<string>;
}): boolean {
  const { edge, knownNodeIds } = args;

  return knownNodeIds.has(edge.sourceId) && knownNodeIds.has(edge.targetId);
}

function buildVisibleFallbackCanonicalEdge(edge: CanvasAuthoringVisibleEdge): CanonicalEdge {
  return {
    id: buildVisibleEdgeId(edge),
    sourceId: edge.sourceId,
    targetId: edge.targetId,
    relation: 'lineage',
  };
}

function retainsEdge(
  edge: CanonicalEdge,
  visible: ReadonlySet<string>,
  signatures: ReadonlySet<string>
): boolean {
  return (
    !visible.has(edge.sourceId) ||
    !visible.has(edge.targetId) ||
    signatures.has(edgeSignature(edge))
  );
}

function applyVisibleEdgeMetadata(
  canonical: CanonicalEdge,
  edge: CanvasAuthoringVisibleEdge
): CanonicalEdge {
  const metadata = withWorkspaceGraphAuthoringEdgeExecutionGate(
    canonical.metadata,
    edge.executionGate ?? 'open'
  );
  const projected = { ...canonical };
  if (metadata == null && edge.inputBindings == null) delete projected.metadata;
  else
    projected.metadata = {
      ...metadata,
      ...(edge.inputBindings == null ? {} : { inputBindings: edge.inputBindings }),
    };
  return projected;
}

function mergeDraftSemanticEdges(args: {
  draftSemanticGraph: CanvasAuthoringSemanticGraph | null;
  visibleEdges: readonly CanvasAuthoringVisibleEdge[];
  knownNodeIds: ReadonlySet<string>;
  visibleNodeIds: ReadonlySet<string>;
}): CanonicalEdge[] {
  const { draftSemanticGraph, visibleEdges, knownNodeIds, visibleNodeIds } = args;
  const visibleSignatures = new Set(visibleEdges.map(edgeSignature));
  const retained = (draftSemanticGraph?.canonicalEdges ?? []).filter(
    (edge) =>
      hasKnownCanvasAuthoringEdgeNodes({ edge, knownNodeIds }) &&
      retainsEdge(edge, visibleNodeIds, visibleSignatures)
  );
  const mergedEdges = new Map(retained.map((edge) => [edgeSignature(edge), edge]));
  for (const edge of visibleEdges) {
    if (!hasKnownCanvasAuthoringEdgeNodes({ edge, knownNodeIds })) continue;
    const signature = edgeSignature(edge);
    const canonical = mergedEdges.get(signature) ?? buildVisibleFallbackCanonicalEdge(edge);
    const projected = applyVisibleEdgeMetadata(canonical, edge);
    mergedEdges.set(signature, projected);
  }

  return [...mergedEdges.values()];
}

export function buildCanvasAuthoringGraphProjection({
  visibleNodeIds,
  visibleEdges,
  draftSemanticGraph,
  localCanonicalNodes,
  localDefinitionEdges = [],
}: BuildCanvasAuthoringGraphProjectionArgs): CanvasAuthoringGraphProjection {
  const scopedNodeIds = [
    ...new Set([
      ...visibleNodeIds,
      ...(draftSemanticGraph?.canonicalNodes ?? [])
        .filter(
          (node) =>
            (node.role === 'input' || node.role === 'transform') &&
            workspaceNodeDefinitionId(node) == null
        )
        .map((node) => node.id),
      ...localCanonicalNodes
        .filter(
          (node) =>
            (node.role === 'input' || node.role === 'transform') &&
            workspaceNodeDefinitionId(node) == null
        )
        .map((node) => node.id),
    ]),
  ];
  const canonicalNodes = mergeDraftSemanticNodes({
    draftSemanticGraph,
    localCanonicalNodes,
    scopedNodeIds,
  });
  const visibleIds = new Set(visibleNodeIds);
  const knownNodeIds = new Set(canonicalNodes.map((node) => node.id));
  const canonicalEdges = mergeDraftSemanticEdges({
    draftSemanticGraph,
    visibleEdges: [...localDefinitionEdges, ...visibleEdges],
    knownNodeIds,
    visibleNodeIds: visibleIds,
  });

  return {
    canonicalNodes,
    canonicalEdges,
    canonicalNodesById: new Map(canonicalNodes.map((node) => [node.id, node])),
    canonicalEdgeIdBySignature: new Map(
      canonicalEdges.map((edge) => [edgeSignature(edge), edge.id])
    ),
    canonicalEdgeBySignature: new Map(canonicalEdges.map((edge) => [edgeSignature(edge), edge])),
  };
}

export function resolveCanvasAuthoringVisibleEdgeId(args: {
  edge: CanvasAuthoringEdgeRef;
  canonicalEdgeIdBySignature: ReadonlyMap<string, string>;
}): string {
  const { edge, canonicalEdgeIdBySignature } = args;

  return canonicalEdgeIdBySignature.get(edgeSignature(edge)) ?? buildVisibleEdgeId(edge);
}
