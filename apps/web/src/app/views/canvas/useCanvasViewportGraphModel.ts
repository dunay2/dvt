/** Owned concern: project semantic authoring truth into React Flow viewport state only. */
import { useEdgesState, useNodesState, type Edge } from '@xyflow/react';
import { useEffect, useMemo, useRef, useState } from 'react';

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
  const presentationByNodeId = useCanvasNodePresentations({
    nodes: [...canonicalNodesById.values()],
    edges: [
      ...[...canonicalEdgeBySignature.values()].filter(
        (edge) => !visibleNodeIds.includes(edge.sourceId) || !visibleNodeIds.includes(edge.targetId)
      ),
      ...visibleEdges,
    ],
  });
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
  const [owner, setOwner] = useState(canvasId);
  if (owner !== canvasId) {
    setOwner(canvasId);
    setNodes(initialNodes);
    setEdges(initialEdges);
  }

  const baseline = useRef({ canvasId, persistedNodePositions });
  useEffect(() => {
    const previous = baseline.current;
    baseline.current = { canvasId, persistedNodePositions };
    if (previous.canvasId !== canvasId) return;
    setNodes((current) => {
      const next = reconcileViewportNodes(initialNodes, current, previous.persistedNodePositions);
      return viewportNodesEqual(current, next) ? current : next;
    });
  }, [canvasId, initialNodes, persistedNodePositions, setNodes]);

  useEffect(() => {
    setEdges((current) =>
      canvasViewportEdgesEqual(current, initialEdges) ? current : initialEdges
    );
  }, [initialEdges, edges, setEdges]);

  // A delayed working set must supply both collections on its first frame.
  // Never replace a live editing queue from inside render.
  const adopting = (nodes.length === 0) !== (initialNodes.length === 0);

  return {
    nodes: adopting ? initialNodes : nodes,
    edges: adopting ? initialEdges : edges,
    setNodes,
    setEdges,
    onNodesChange,
    onEdgesChange,
  };
}
