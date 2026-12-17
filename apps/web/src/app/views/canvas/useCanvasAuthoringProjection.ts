/** Owned concern: compose semantic authoring projection and viewport projection into one route-facing graph model. */
import { useMemo } from 'react';
import { canvasDraftEdgeExecutionGate } from './canvasDraftEdgeExecutionGate';

import { buildCanvasCanonicalSnapshot } from './canvasCanonicalSnapshot';
import { buildCanvasAuthoringGraphProjection } from './canvasAuthoringGraphProjection';
import type { CanvasDraftEdge } from './canvasDraftSession';
import type { GraphAuthorityQueryState } from './canvasDraftLifecycle.types';
import { useCanvasViewportGraphModel } from './useCanvasViewportGraphModel';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasAuthoringSemanticGraph } from '../../services/workspace/workspaceGraphDraftProjection';

type UseCanvasAuthoringProjectionArgs = {
  canvasId: string | null;
  graphAuthorityQuery: GraphAuthorityQueryState;
  visibleNodeIds: string[];
  visibleEdges: CanvasDraftEdge[];
  draftSemanticGraph: CanvasAuthoringSemanticGraph | null;
  localCanonicalNodes: readonly CanonicalNode[];
  localDefinitionEdges?: readonly CanvasDraftEdge[];
  columnLevelLineageEnabled: boolean;
  persistedNodePositions: Record<string, { x: number; y: number }>;
  frozenNodeIds: ReadonlySet<string>;
};

function buildAuthoringReconcileSnapshot(args: {
  draftSemanticGraph: CanvasAuthoringSemanticGraph | null;
  localCanonicalNodes: readonly CanonicalNode[];
}) {
  const { draftSemanticGraph, localCanonicalNodes } = args;
  const canonicalNodeIds = [
    ...new Set([
      ...(draftSemanticGraph?.canonicalNodes.map((node) => node.id) ?? []),
      ...localCanonicalNodes.map((node) => node.id),
    ]),
  ];
  const canonicalEdges: CanvasDraftEdge[] = (draftSemanticGraph?.canonicalEdges ?? []).map(
    canvasDraftEdgeExecutionGate.fromAuthoringEdge
  );

  return buildCanvasCanonicalSnapshot(
    canonicalNodeIds.map((id) => ({ id })),
    canonicalEdges
  );
}

export function useCanvasAuthoringProjection({
  canvasId,
  graphAuthorityQuery,
  visibleNodeIds,
  visibleEdges,
  draftSemanticGraph,
  localCanonicalNodes,
  localDefinitionEdges,
  columnLevelLineageEnabled,
  persistedNodePositions,
  frozenNodeIds,
}: UseCanvasAuthoringProjectionArgs) {
  const authoringGraphProjection = useMemo(
    () =>
      buildCanvasAuthoringGraphProjection({
        visibleNodeIds,
        visibleEdges,
        draftSemanticGraph,
        localCanonicalNodes,
        localDefinitionEdges,
      }),
    [draftSemanticGraph, localCanonicalNodes, localDefinitionEdges, visibleEdges, visibleNodeIds]
  );
  const viewportGraphModel = useCanvasViewportGraphModel({
    canvasId,
    visibleNodeIds,
    visibleEdges,
    canonicalNodesById: authoringGraphProjection.canonicalNodesById,
    canonicalEdgeIdBySignature: authoringGraphProjection.canonicalEdgeIdBySignature,
    canonicalEdgeBySignature: authoringGraphProjection.canonicalEdgeBySignature,
    columnLevelLineageEnabled,
    persistedNodePositions,
    frozenNodeIds,
  });
  const canonicalSnapshot = useMemo(
    () =>
      buildAuthoringReconcileSnapshot({
        draftSemanticGraph,
        localCanonicalNodes,
      }),
    [draftSemanticGraph, localCanonicalNodes]
  );

  return {
    graphModel: {
      graphAuthorityQuery,
      canonicalNodes: authoringGraphProjection.canonicalNodes,
      canonicalEdges: authoringGraphProjection.canonicalEdges,
      canonicalNodesById: authoringGraphProjection.canonicalNodesById,
      nodes: viewportGraphModel.nodes,
      edges: viewportGraphModel.edges,
      setNodes: viewportGraphModel.setNodes,
      setEdges: viewportGraphModel.setEdges,
      onNodesChange: viewportGraphModel.onNodesChange,
      onEdgesChange: viewportGraphModel.onEdgesChange,
    },
    canonicalSnapshot,
  };
}
