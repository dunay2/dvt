/** Owned concern: keep Model-local relation identity independent of revision-bound locators. */
import { useState } from 'react';
import type {
  CanvasRelationalTreeProjection,
  CanvasRelationalTreeNode,
} from './canvasRelationalTreeProjection';
import { flattenCanvasRelationalTree } from './canvasRelationalTreeWorkbenchModel';

function selectedRelation(
  nodes: readonly CanvasRelationalTreeNode[],
  current: Readonly<{ relationId: string | null; locator: string | null }> | null
) {
  const index = nodes.findIndex((node) =>
    current?.relationId != null
      ? node.relationId === current.relationId
      : node.locator === current?.locator
  );
  const position = Math.max(0, index);
  return { selectedNode: nodes[position] ?? null, selectedOrdinal: position + 1 };
}

export function useCanvasRelationalSelection(
  modelId: string,
  projection: CanvasRelationalTreeProjection | null
) {
  const [selection, setSelection] = useState<{
    modelId: string;
    relationId: string | null;
    locator: string | null;
  } | null>(null);
  const current = selection?.modelId === modelId ? selection : null;
  const nodes = projection == null ? [] : flattenCanvasRelationalTree(projection.root);
  const { selectedNode, selectedOrdinal } = selectedRelation(nodes, current);
  const selectRelation = (relationId: string | null) =>
    setSelection({ modelId, relationId, locator: null });
  const selectTreeNode = (locator: string) => {
    const node = nodes.find((entry) => entry.locator === locator) ?? null;
    setSelection({
      modelId,
      locator,
      relationId: node?.relationId ?? null,
    });
    return node;
  };
  return {
    selectedNode,
    selectedOrdinal,
    selectedLocator: selectedNode?.locator ?? '',
    // A newly authored relation need not exist in the applied projection yet.
    selectedRelationId: current?.relationId ?? selectedNode?.relationId ?? null,
    selectRelation,
    selectTreeNode,
  };
}
