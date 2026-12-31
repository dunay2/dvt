/** Owned concern: project algebraic drop intent from React Flow node geometry. */
import type { Node } from '@xyflow/react';
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useCanvasDocumentValue } from './useCanvasDocumentValue';

import type {
  CanvasAlgebraicCompositionIdentity,
  CanvasAlgebraicCompositionOperation,
} from './canvasAlgebraicComposition';
import {
  locateCanvasAlgebraicDrop,
  resolveCanvasAlgebraicDropIndex,
} from './canvasAlgebraicDropGeometry';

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
  sourceNodeId: string;
  targetNodeId: string;
  operations: CanvasAlgebraicCompositionOperation[];
  activeOperation: CanvasAlgebraicCompositionOperation;
};

export function resolveCanvasAlgebraicDropHover(
  draggedNode: Node,
  nodes: readonly Node[]
): CanvasAlgebraicDropHover | null {
  const hit = locateCanvasAlgebraicDrop(draggedNode, nodes);
  if (!hit) return null;
  const { target, point } = hit;
  const data = target.data as AlgebraicNodeData;
  if (typeof data.resolveAlgebraicCompositionOperations !== 'function') return null;
  const identity = { sourceNodeId: draggedNode.id, targetNodeId: target.id };
  const operations = data.resolveAlgebraicCompositionOperations(identity);
  if (operations.length === 0) return null;
  const activeIndex = resolveCanvasAlgebraicDropIndex({
    ...point,
    operationCount: operations.length,
  });
  const activeOperation = activeIndex === null ? undefined : operations[activeIndex];
  return activeOperation ? { ...identity, operations, activeOperation } : null;
}

function sameOffer(
  a: CanvasAlgebraicDropHover | null,
  b: CanvasAlgebraicDropHover | null
): boolean {
  if (!a || !b) return a === b;
  return (
    a.sourceNodeId === b.sourceNodeId &&
    a.targetNodeId === b.targetNodeId &&
    a.activeOperation === b.activeOperation &&
    a.operations.length === b.operations.length &&
    a.operations.every((choice, index) => choice === b.operations[index])
  );
}

function currentOffer(
  node: Node,
  selection: Node[],
  nodes: Node[]
): CanvasAlgebraicDropHover | null {
  if (selection.length !== 1 || selection[0]?.id !== node.id) return null;
  return resolveCanvasAlgebraicDropHover(node, nodes);
}

function commitDrop(
  nodes: Node[],
  hover: CanvasAlgebraicDropHover,
  node: Node,
  selection: Node[]
): void {
  // A changed target or menu must not turn a release into a different command.
  if (!nodes.some((card) => card.id === hover.sourceNodeId && !card.hidden)) return;
  if (!sameOffer(hover, currentOffer(node, selection, nodes))) return;
  const target = nodes.find((card) => card.id === hover.targetNodeId);
  const data = target?.data as AlgebraicNodeData | undefined;
  data?.onComposeCanvasNodes?.({
    sourceNodeId: hover.sourceNodeId,
    targetNodeId: hover.targetNodeId,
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
    hoverRef.current = null;
  }, [canvasId]);
  const updateHover = useCallback(
    (nextHover: CanvasAlgebraicDropHover | null) => {
      if (sameOffer(hoverRef.current, nextHover)) return;
      hoverRef.current = nextHover;
      setHover(() => nextHover);
    },
    [setHover]
  );
  useLayoutEffect(() => {
    nodesRef.current = enabled ? nodes : [];
    if (!enabled) updateHover(null);
  }, [enabled, nodes, updateHover]);
  const projectedNodes = useMemo(() => withDropTarget(nodes, hover), [hover, nodes]);
  const handleNodeDrag = useCallback(
    (node: Node, selection: Node[]) => {
      if (isActive()) updateHover(currentOffer(node, selection, nodesRef.current));
    },
    [isActive, updateHover]
  );
  const handleNodeDragStop = useCallback(
    (node: Node, selection: Node[]) => {
      const offer = hoverRef.current;
      if (!offer || !isActive()) return;
      updateHover(null);
      commitDrop(nodesRef.current, offer, node, selection);
    },
    [isActive, updateHover]
  );
  return { nodes: projectedNodes, handleNodeDrag, handleNodeDragStop };
}
