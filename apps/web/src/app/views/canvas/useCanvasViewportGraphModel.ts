/** Owned concern: project semantic authoring truth into React Flow viewport state only. */
import { useEdgesState, useNodesState, type Edge } from '@xyflow/react';
import { useLayoutEffect, useMemo, useState } from 'react';

import { getPluginPortMap } from '../../plugins/registry';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import { buildCanvasConnectionCompatibilityByNodeId } from './canvasConnectionCompatibilityPresenter';
import { projectViewportNodes, reconcileViewportNodes } from './canvasViewportNodeProjection';
import { resolveCanvasGrid } from './canvasNodePlacement';
import { viewportNodesEqual } from './canvasViewportNodeEquality';
import { useCanvasNodePresentations } from './useCanvasNodePresentations';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { CanvasDraftEdge } from './canvasDraftSession';
import {
  canvasViewportEdgesEqual,
  projectCanvasViewportEdges,
} from './canvasViewportEdgeProjection';

type UseCanvasViewportGraphModelArgs = {
  canvasId?: string | null;
  visibleNodeIds: string[];
  visibleEdges: CanvasDraftEdge[];
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  canonicalEdgeIdBySignature: ReadonlyMap<string, string>;
  canonicalEdgeBySignature?: ReadonlyMap<string, CanonicalEdge>;
  columnLevelLineageEnabled: boolean;
  persistedNodePositions: Record<string, { x: number; y: number }>;
  frozenNodeIds?: ReadonlySet<string>;
};

const emptyEdges = new Map<string, CanonicalEdge>();
const emptyFrozenIds = new Set<string>();

export function useCanvasViewportGraphModel(args: UseCanvasViewportGraphModelArgs) {
  const {
    visibleEdges,
    visibleNodeIds,
    canonicalNodesById,
    canonicalEdgeIdBySignature,
    canonicalEdgeBySignature = emptyEdges,
  } = args;
  const projection = useNodeProjection(args);
  const { locale } = projection;
  const initialEdges = useMemo(
    () =>
      projectCanvasViewportEdges({
        visibleEdges,
        allowedNodeIds: new Set(visibleNodeIds.filter((nodeId) => canonicalNodesById.has(nodeId))),
        canonicalEdgeIdBySignature,
        canonicalEdgeBySignature,
        canonicalNodesById,
        locale,
      }),
    [
      locale,
      canonicalEdgeIdBySignature,
      canonicalEdgeBySignature,
      canonicalNodesById,
      visibleEdges,
      visibleNodeIds,
    ]
  );
  return useDocumentGraph(args.canvasId, projection, initialEdges);
}

function useNodeProjection({
  visibleNodeIds,
  visibleEdges,
  canonicalNodesById,
  canonicalEdgeBySignature = emptyEdges,
  columnLevelLineageEnabled,
  persistedNodePositions,
  frozenNodeIds = emptyFrozenIds,
}: UseCanvasViewportGraphModelArgs) {
  const applicationLanguage = useApplicationLanguageStore((state) => state.language);
  const graph = useMemo(() => {
    const visible = new Set(visibleNodeIds);
    const hiddenEdges = [...canonicalEdgeBySignature.values()].filter(
      (edge) => !visible.has(edge.sourceId) || !visible.has(edge.targetId)
    );
    return { nodes: [...canonicalNodesById.values()], edges: [...hiddenEdges, ...visibleEdges] };
  }, [canonicalNodesById, canonicalEdgeBySignature, visibleNodeIds, visibleEdges]);
  const presentationByNodeId = useCanvasNodePresentations(graph);
  const portCompatibilityByNodeId = useMemo(
    () =>
      buildCanvasConnectionCompatibilityByNodeId({
        visibleNodeIds,
        visibleEdges,
        canonicalNodesById,
        pluginPortMap: getPluginPortMap(),
      }),
    [canonicalNodesById, visibleEdges, visibleNodeIds]
  );

  return useMemo(
    () => ({
      visibleNodeIds,
      visibleEdges,
      canonicalNodesById,
      columnLevelLineageEnabled,
      persistedNodePositions: resolveCanvasGrid(visibleNodeIds, persistedNodePositions),
      frozenNodeIds,
      portCompatibilityByNodeId,
      locale: applicationLanguage,
      presentationByNodeId,
    }),
    [
      canonicalNodesById,
      columnLevelLineageEnabled,
      persistedNodePositions,
      frozenNodeIds,
      portCompatibilityByNodeId,
      visibleEdges,
      visibleNodeIds,
      applicationLanguage,
      presentationByNodeId,
    ]
  );
}

function useDocumentGraph(
  canvasId: string | null | undefined,
  projection: Parameters<typeof projectViewportNodes>[0],
  initialEdges: Edge[]
) {
  const { persistedNodePositions } = projection;
  const initialNodes = useMemo(() => projectViewportNodes(projection), [projection]);
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [localEdges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  // React Flow measures its controlled list during layout. Adopt each document
  // revision before that layout, including edits that keep the same card count.
  const [revision, setRevision] = useState({ canvasId, initialNodes, persistedNodePositions });
  const switched = revision.canvasId !== canvasId;
  const sameNodes = useMemo(
    () => viewportNodesEqual(revision.initialNodes, initialNodes),
    [revision.initialNodes, initialNodes]
  );
  if (switched || !sameNodes) {
    setRevision({ canvasId, initialNodes, persistedNodePositions });
    if (switched) setEdges(initialEdges);
    // A command may have already placed a new card at the drop point.
    setNodes(
      switched
        ? initialNodes
        : reconcileViewportNodes(initialNodes, nodes, revision.persistedNodePositions)
    );
  }
  // Connection commands and React Flow selection can arrive in either order.
  // Show only the document's edges and align the local buffer before the next gesture.
  const edges = useMemo(
    () => (canvasViewportEdgesEqual(localEdges, initialEdges) ? localEdges : initialEdges),
    [localEdges, initialEdges]
  );
  useLayoutEffect(() => {
    if (localEdges !== edges) setEdges(edges);
  }, [localEdges, edges, setEdges]);

  return {
    nodes,
    edges,
    setNodes,
    setEdges,
    onNodesChange,
    onEdgesChange,
  };
}
