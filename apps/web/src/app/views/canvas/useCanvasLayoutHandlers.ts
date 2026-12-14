/** Owned concern: translate layout requests into projected node and edge repositioning. */

import { WORKSPACE_GRAPH_CARD_PITCH } from '@dvt/contracts';
import { useCallback } from 'react';
import { toast } from 'sonner';

import type { CanvasLayoutContracts } from './canvasGraphHandlerContracts';
import { getLayoutedElements } from './canvasGraphUtils';
import { canvasViewCopy } from './copy';

type UseCanvasLayoutHandlersArgs = CanvasLayoutContracts;

type UseCanvasLayoutHandlersResult = {
  handleAutoLayout: () => void;
};

export function useCanvasLayoutHandlers({
  state,
  effects,
  policy,
}: UseCanvasLayoutHandlersArgs): UseCanvasLayoutHandlersResult {
  const { nodes, edges } = state;
  const { setNodes, setEdges, onLayoutComplete } = effects;
  const { canEditEdges, gridSize, canvasSnapToGrid } = policy;

  const handleAutoLayout = useCallback(() => {
    if (!canEditEdges) {
      toast.error(canvasViewCopy.mutationUnavailableMessage);
      return;
    }

    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(nodes, edges, {
      gridSize,
      nodeSize: {
        width: WORKSPACE_GRAPH_CARD_PITCH.x - 64,
        height: WORKSPACE_GRAPH_CARD_PITCH.y - 100,
      },
      nodesep: 100 + gridSize,
      snapToGrid: canvasSnapToGrid,
    });
    setNodes(layoutedNodes);
    setEdges(layoutedEdges);
    toast.success(canvasViewCopy.layoutAppliedMessage);
    onLayoutComplete(
      Object.fromEntries(
        layoutedNodes.map((node) => [node.id, { x: node.position.x, y: node.position.y }])
      )
    );
  }, [
    canEditEdges,
    canvasSnapToGrid,
    edges,
    gridSize,
    nodes,
    onLayoutComplete,
    setEdges,
    setNodes,
  ]);

  return {
    handleAutoLayout,
  };
}
