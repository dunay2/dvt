/** Owned concern: persist Canvas viewport and node-layout observations after route readiness. */

import type { Node, ReactFlowProps } from '@xyflow/react';
import { useCallback, useEffect, useRef } from 'react';
import { areCanvasPositionsEqual, type CanvasPosition } from '../../types/canvasPositions';

import { validCanvasViewport } from './canvasViewportBounds';

type CanvasViewport = { x: number; y: number; zoom: number };
type CanvasNodePositions = Record<string, CanvasPosition>;
type SaveCanvasNodePositions = (positions: CanvasNodePositions) => void;

function areViewportsEqual(left: CanvasViewport | null, right: CanvasViewport | null): boolean {
  if (left == null && right == null) {
    return true;
  }

  if (left == null || right == null) {
    return false;
  }

  return left.x === right.x && left.y === right.y && left.zoom === right.zoom;
}

type UseCanvasLayoutPersistenceArgs = {
  hasHydrated: boolean;
  isGraphQueryPending: boolean;
  workspaceLayoutKey: string;
  viewportLayoutKey?: string | null;
  nodes: readonly Node[];
  persistedViewport: CanvasViewport | null;
  persistedNodePositions: CanvasNodePositions;
  setCanvasViewport: (layoutKey: string, viewport: CanvasViewport) => void;
  setCanvasNodePositions: (layoutKey: string, positions: CanvasNodePositions) => void;
};

function extractNodePositions(nodes: readonly Node[]): CanvasNodePositions {
  return Object.fromEntries(
    nodes.map((node) => [node.id, { x: node.position.x, y: node.position.y }])
  );
}

function mergeDraggedNodePosition(allNodes: readonly Node[], draggedNode: Node): Node[] {
  const nodesWithDraggedPosition = allNodes.map((node) =>
    node.id === draggedNode.id ? { ...node, position: draggedNode.position } : node
  );

  return allNodes.some((node) => node.id === draggedNode.id)
    ? nodesWithDraggedPosition
    : [...nodesWithDraggedPosition, draggedNode];
}

function hasSettledDragFrame(nodes: readonly Node[]): boolean {
  return nodes.some((node) => node.dragging === false);
}

function hasActiveDragFrame(nodes: readonly Node[]): boolean {
  return nodes.some((node) => node.dragging === true);
}

function didNodePositionsChange(
  previousNodePositions: CanvasNodePositions | null,
  nextNodePositions: CanvasNodePositions
): boolean {
  return (
    previousNodePositions != null &&
    !areCanvasPositionsEqual(previousNodePositions, nextNodePositions)
  );
}

function shouldSaveObservedNodePositions(args: {
  hasSettledDrag: boolean;
  nodePositionsChanged: boolean;
  persistedNodePositions: CanvasNodePositions;
  nextNodePositions: CanvasNodePositions;
}): boolean {
  const hasSaveCandidate = args.hasSettledDrag || args.nodePositionsChanged;

  return (
    hasSaveCandidate &&
    !areCanvasPositionsEqual(args.persistedNodePositions, args.nextNodePositions)
  );
}

function usePersistSettledNodePositions({
  nodes,
  persistedNodePositions,
  saveNodePositions,
}: {
  nodes: readonly Node[];
  persistedNodePositions: CanvasNodePositions;
  saveNodePositions: SaveCanvasNodePositions;
}) {
  const observedNodeDragRef = useRef(false);
  const lastNodePositionsRef = useRef<CanvasNodePositions | null>(null);

  useEffect(() => {
    if (hasActiveDragFrame(nodes)) {
      observedNodeDragRef.current = true;
      return;
    }

    const nextNodePositions = extractNodePositions(nodes);
    const previousNodePositions = lastNodePositionsRef.current;
    lastNodePositionsRef.current = nextNodePositions;

    if (observedNodeDragRef.current) {
      observedNodeDragRef.current = false;
      return;
    }

    if (
      !shouldSaveObservedNodePositions({
        hasSettledDrag: hasSettledDragFrame(nodes),
        nodePositionsChanged: didNodePositionsChange(previousNodePositions, nextNodePositions),
        persistedNodePositions,
        nextNodePositions,
      })
    ) {
      return;
    }

    saveNodePositions(nextNodePositions);
  }, [nodes, persistedNodePositions, saveNodePositions]);
}

function useCanvasNodePositionSave({
  canPersistNodePositions,
  workspaceLayoutKey,
  setCanvasNodePositions,
}: {
  canPersistNodePositions: boolean;
  workspaceLayoutKey: string;
  setCanvasNodePositions: (layoutKey: string, positions: CanvasNodePositions) => void;
}): SaveCanvasNodePositions {
  return useCallback<SaveCanvasNodePositions>(
    (positions) => {
      if (!canPersistNodePositions) {
        return;
      }

      setCanvasNodePositions(workspaceLayoutKey, positions);
    },
    [canPersistNodePositions, setCanvasNodePositions, workspaceLayoutKey]
  );
}

function useCanvasNodePositionPersistence({
  canPersistNodePositions,
  workspaceLayoutKey,
  nodes,
  persistedNodePositions,
  setCanvasNodePositions,
}: {
  canPersistNodePositions: boolean;
  workspaceLayoutKey: string;
  nodes: readonly Node[];
  persistedNodePositions: CanvasNodePositions;
  setCanvasNodePositions: (layoutKey: string, positions: CanvasNodePositions) => void;
}) {
  const pendingNodePositionsRef = useRef<CanvasNodePositions | null>(null);
  const handleNodePositionsSave = useCanvasNodePositionSave({
    canPersistNodePositions,
    workspaceLayoutKey,
    setCanvasNodePositions,
  });
  const saveOrQueueNodePositions = useCallback<SaveCanvasNodePositions>(
    (positions) => {
      if (!canPersistNodePositions) {
        pendingNodePositionsRef.current = positions;
        return;
      }

      pendingNodePositionsRef.current = null;
      handleNodePositionsSave(positions);
    },
    [canPersistNodePositions, handleNodePositionsSave]
  );

  useEffect(() => {
    if (!canPersistNodePositions || pendingNodePositionsRef.current == null) {
      return;
    }

    const pendingNodePositions = pendingNodePositionsRef.current;
    pendingNodePositionsRef.current = null;
    handleNodePositionsSave(pendingNodePositions);
  }, [canPersistNodePositions, handleNodePositionsSave]);

  usePersistSettledNodePositions({
    nodes,
    persistedNodePositions,
    saveNodePositions: saveOrQueueNodePositions,
  });

  const handleNodeDragStop = useCallback<NonNullable<ReactFlowProps['onNodeDragStop']>>(
    (_event, draggedNode, draggedNodes) => {
      saveOrQueueNodePositions(
        extractNodePositions(mergeDraggedNodePosition([...nodes, ...draggedNodes], draggedNode))
      );
    },
    [nodes, saveOrQueueNodePositions]
  );

  return {
    handleNodePositionsSave: saveOrQueueNodePositions,
    handleNodeDragStop,
  };
}

function useCanvasViewportPersistenceHandler({
  canPersistLayout,
  workspaceLayoutKey,
  persistedViewport,
  setCanvasViewport,
}: {
  canPersistLayout: boolean;
  workspaceLayoutKey: string;
  persistedViewport: CanvasViewport | null;
  setCanvasViewport: (layoutKey: string, viewport: CanvasViewport) => void;
}) {
  return useCallback(
    (viewport: CanvasViewport) => {
      if (!canPersistLayout || !validCanvasViewport(viewport)) {
        return;
      }

      if (areViewportsEqual(persistedViewport, viewport)) {
        return;
      }

      setCanvasViewport(workspaceLayoutKey, viewport);
    },
    [canPersistLayout, persistedViewport, setCanvasViewport, workspaceLayoutKey]
  );
}

export function useCanvasLayoutPersistence({
  hasHydrated,
  isGraphQueryPending,
  workspaceLayoutKey,
  viewportLayoutKey = workspaceLayoutKey,
  nodes,
  persistedViewport,
  persistedNodePositions,
  setCanvasViewport,
  setCanvasNodePositions,
}: UseCanvasLayoutPersistenceArgs) {
  const canPersistNodePositions = hasHydrated;
  const canPersistViewport = hasHydrated && !isGraphQueryPending;
  const { handleNodePositionsSave, handleNodeDragStop } = useCanvasNodePositionPersistence({
    canPersistNodePositions,
    workspaceLayoutKey,
    nodes,
    persistedNodePositions,
    setCanvasNodePositions,
  });
  const handleViewportChange = useCanvasViewportPersistenceHandler({
    canPersistLayout: canPersistViewport && viewportLayoutKey != null,
    workspaceLayoutKey: viewportLayoutKey ?? workspaceLayoutKey,
    persistedViewport,
    setCanvasViewport,
  });

  return {
    viewport: validCanvasViewport(persistedViewport) ? persistedViewport : null,
    handleNodePositionsSave,
    handleNodeDragStop,
    handleViewportChange,
  };
}
