/** Owned concern: project algebraic drop intent from React Flow node geometry. */
import type { Node } from '@xyflow/react';
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useCanvasDocumentValue } from './useCanvasDocumentValue';

import type {
  CanvasAlgebraicCompositionIdentity,
  CanvasAlgebraicCompositionOperation,
} from './canvasAlgebraicComposition';
import { resolveCanvasAlgebraicDropIndex } from './canvasAlgebraicDropGeometry';

type AlgebraicNodeData = Record<string, unknown> & {
  resolveAlgebraicCompositionOperations?: (
    identity: CanvasAlgebraicCompositionIdentity
  ) => CanvasAlgebraicCompositionOperation[];
  onComposeCanvasNodes?: (
    identity: CanvasAlgebraicCompositionIdentity & {
      operation: CanvasAlgebraicCompositionOperation;
    }
  ) => void;
};

export type CanvasAlgebraicDropHover = {
  targetNodeId: string;
  operations: CanvasAlgebraicCompositionOperation[];
  activeOperation: CanvasAlgebraicCompositionOperation;
};

function dimension(node: Node, axis: 'width' | 'height'): number {
  return node.measured?.[axis] ?? node[axis] ?? 0;
}

function containsDropCenter(
  candidate: Node,
  draggedId: string,
  center: Readonly<{ x: number; y: number }>
): boolean {
  if (candidate.hidden || candidate.id === draggedId) return false;
  const width = dimension(candidate, 'width');
  const height = dimension(candidate, 'height');
  return (
    center.x >= candidate.position.x &&
    center.x <= candidate.position.x + width &&
    center.y >= candidate.position.y &&
    center.y <= candidate.position.y + height
  );
}

export function resolveCanvasAlgebraicDropHover(
  draggedNode: Node,
  nodes: readonly Node[]
): CanvasAlgebraicDropHover | null {
  const center = {
    x: draggedNode.position.x + dimension(draggedNode, 'width') / 2,
    y: draggedNode.position.y + dimension(draggedNode, 'height') / 2,
  };
  const target = nodes.find((candidate) => containsDropCenter(candidate, draggedNode.id, center));
  if (target == null) return null;
  const data = target.data as AlgebraicNodeData;
  if (typeof data.resolveAlgebraicCompositionOperations !== 'function') return null;
  const identity = { sourceNodeId: draggedNode.id, targetNodeId: target.id };
  const operations = data.resolveAlgebraicCompositionOperations(identity);
  if (operations.length === 0) return null;
  const activeIndex = resolveCanvasAlgebraicDropIndex({
    operationCount: operations.length,
    width: dimension(target, 'width'),
    height: dimension(target, 'height'),
    x: center.x - target.position.x,
    y: center.y - target.position.y,
  });
  if (activeIndex == null) return null;
  return {
    targetNodeId: target.id,
    operations,
    activeOperation: operations[activeIndex] ?? operations[0]!,
  };
}

function composeVisibleTarget(
  nodes: readonly Node[],
  sourceNodeId: string,
  hover: CanvasAlgebraicDropHover
): void {
  const target = nodes.find((node) => node.id === hover.targetNodeId);
  if (!target || target.hidden) return;
  const { onComposeCanvasNodes } = target.data as AlgebraicNodeData;
  onComposeCanvasNodes?.({
    sourceNodeId,
    targetNodeId: target.id,
    operation: hover.activeOperation,
  });
}

function withDropTarget(nodes: Node[], hover: CanvasAlgebraicDropHover | null): Node[] {
  if (!hover) return nodes;
  const { targetNodeId, operations, activeOperation } = hover;
  return nodes.map((node) =>
    node.id === targetNodeId
      ? { ...node, data: { ...node.data, algebraicDrop: { operations, activeOperation } } }
      : node
  );
}

export function useCanvasAlgebraicDrop(
  nodes: Node[],
  enabled: boolean,
  canvasId: string | undefined
) {
  const [hover, setHover, isActive] = useCanvasDocumentValue<CanvasAlgebraicDropHover | null>(
    canvasId,
    null
  );
  const hoverRef = useRef<CanvasAlgebraicDropHover | null>(null);
  const nodesRef = useRef(nodes);
  useLayoutEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);
  useLayoutEffect(() => {
    hoverRef.current = null;
  }, [canvasId]);
  const updateHover = useCallback(
    (nextHover: CanvasAlgebraicDropHover | null) => {
      if (!isActive()) return;
      hoverRef.current = nextHover;
      setHover(() => nextHover);
    },
    [isActive, setHover]
  );
  const projectedNodes = useMemo(() => withDropTarget(nodes, hover), [hover, nodes]);
  const handleNodeDrag = useCallback(
    (draggedNode: Node, draggedNodes: Node[]) => {
      const nextHover =
        enabled && draggedNodes.length === 1
          ? resolveCanvasAlgebraicDropHover(draggedNode, nodesRef.current)
          : null;
      updateHover(nextHover);
    },
    [enabled, updateHover]
  );
  const handleNodeDragStop = useCallback(
    (draggedNode: Node, _draggedNodes: Node[]) => {
      if (!isActive()) return;
      const currentHover = hoverRef.current;
      if (enabled && currentHover)
        composeVisibleTarget(nodesRef.current, draggedNode.id, currentHover);
      updateHover(null);
    },
    [enabled, updateHover, isActive]
  );
  return { nodes: projectedNodes, handleNodeDrag, handleNodeDragStop };
}
