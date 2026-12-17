/** Identify visible dependency boundaries before folding the JOIN presentation. */
import type { CanvasRelationalTreePlacedNode } from './canvasRelationalTreeGeometry';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import type { CanvasStagedOperation } from './canvasStagedOperation';

export function isJoin(node: CanvasRelationalTreeNode | undefined): boolean {
  return node?.operator === 'join' || node?.operator === 'cross';
}

export function indexJoinTopology(
  nodes: readonly CanvasRelationalTreePlacedNode[],
  staged: readonly CanvasStagedOperation[]
) {
  const byId = new Map(
    nodes.flatMap(({ node }) => (node.relationId == null ? [] : [[node.relationId, node] as const]))
  );
  const stagedById = new Map(staged.map(({ id, inputs }) => [id, inputs]));
  const inputs = new Map<string, readonly (string | null)[]>();
  const consumers = new Map<string, Set<string>>();
  for (const [id, node] of byId) {
    const operands = stagedById.get(id) ?? node.children.map((child) => child.node.relationId);
    inputs.set(id, operands);
    for (const operand of operands) {
      if (operand == null) continue;
      const downstream = consumers.get(operand) ?? new Set<string>();
      downstream.add(id);
      consumers.set(operand, downstream);
    }
  }
  return { byId, inputs, consumers };
}

export type JoinTopology = ReturnType<typeof indexJoinTopology>;

/** Stop at a producer whose own incoming or outgoing connections need the canvas. */
export function canFoldJoinInput(
  id: string,
  graph: JoinTopology,
  cache: Map<string, boolean>
): boolean {
  const cached = cache.get(id);
  if (cached != null) return cached;
  const node = graph.byId.get(id);
  if (node == null || graph.consumers.get(id)?.size !== 1) return false;
  if (node.operator === 'read') return true;
  if (!isJoin(node)) return false;
  cache.set(id, false);
  const internal = (graph.inputs.get(id) ?? []).every(
    (input) => input == null || canFoldJoinInput(input, graph, cache)
  );
  cache.set(id, internal);
  return internal;
}
