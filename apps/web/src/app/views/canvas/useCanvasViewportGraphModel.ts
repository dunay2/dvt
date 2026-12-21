/** Owned concern: project semantic authoring truth into React Flow viewport state only. */
import { useEdgesState, useNodesState, type Edge } from '@xyflow/react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';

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
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  // A saved working set can arrive after the document opens. Adopt both
  // collections before React Flow measures them, without resetting live edits.
  const populated = initialNodes.length > 0;
  const [owner, setOwner] = useState({ canvasId, populated });
  if (owner.canvasId !== canvasId || owner.populated !== populated) {
    setOwner({ canvasId, populated });
    // A create command may have queued the first card at its drop position.
    const pending = owner.canvasId === canvasId && nodes.length > 0;
    setNodes(pending ? reconcileViewportNodes(initialNodes, nodes, {}) : initialNodes);
    setEdges(initialEdges);
  }

  // React Flow publishes dimensions during layout. Reconcile in the same phase
  // so a pending passive update cannot replay the first measurement.
  const baseline = useRef({ canvasId, persistedNodePositions });
  useLayoutEffect(() => {
    const previous = baseline.current;
    baseline.current = { canvasId, persistedNodePositions };
    if (previous.canvasId !== canvasId) return;
    setNodes((current) => {
      const next = reconcileViewportNodes(initialNodes, current, previous.persistedNodePositions);
      return viewportNodesEqual(current, next) ? current : next;
    });
  }, [canvasId, initialNodes, persistedNodePositions, setNodes]);

  useLayoutEffect(() => {
    setEdges((current) =>
      canvasViewportEdgesEqual(current, initialEdges) ? current : initialEdges
    );
  }, [initialEdges, edges, setEdges]);

  return {
    nodes,
    edges,
    setNodes,
    setEdges,
    onNodesChange,
    onEdgesChange,
  };
}
