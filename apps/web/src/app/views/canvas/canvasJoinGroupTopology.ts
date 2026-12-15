/** Identify visible dependency boundaries before folding the JOIN presentation. */
import type { CanvasRelationalTreePlacedNode } from './canvasRelationalTreeGeometry';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import { isJoinStage } from './canvasJoinExtension';
import { flattenCanvasRelationalTree } from './canvasRelationalTreeWorkbenchModel';
import {
  readCanvasStagedCompositionSignature,
  type CanvasStagedOperation,
} from './canvasStagedOperation';

export function isJoin(node: CanvasRelationalTreeNode | undefined): boolean {
  return node != null && isJoinStage(node.operator);
}

export function canvasJoinIds(
  root: CanvasRelationalTreeNode | null,
  operations: readonly CanvasStagedOperation[] = []
): ReadonlySet<string> {
  const tree = root == null ? [] : flattenCanvasRelationalTree(root);
  const saved = tree.filter(isJoin).flatMap((node) => node.relationId ?? []);
  const staged = operations.filter(({ operation }) =>
    isJoinStage(readCanvasStagedCompositionSignature(operation).operator)
  );
  return new Set([...saved, ...staged.map(({ id }) => id)]);
}

function canonicalInputs(node: CanvasRelationalTreeNode, ids: ReadonlyMap<string, string>) {
  if (node.sharedInputLocator != null) return [ids.get(node.sharedInputLocator) ?? null];
  return node.children.map((child) => child.node.relationId);
}

function indexRelations(nodes: readonly CanvasRelationalTreePlacedNode[]) {
  const byId = new Map<string, CanvasRelationalTreeNode>();
  const ids = new Map<string, string>();
  for (const { node } of nodes) {
    if (node.relationId == null) continue;
    byId.set(node.relationId, node);
    ids.set(node.locator, node.relationId);
  }
  return { byId, ids };
}

function registerConsumer(
  consumers: Map<string, Set<string>>,
  source: string,
  target: string
): void {
  const downstream = consumers.get(source) ?? new Set<string>();
  downstream.add(target);
  consumers.set(source, downstream);
}

export function indexJoinTopology(
  nodes: readonly CanvasRelationalTreePlacedNode[],
  staged: readonly CanvasStagedOperation[]
) {
  const { byId, ids } = indexRelations(nodes);
  const stagedById = new Map(staged.map(({ id, inputs }) => [id, inputs]));
  const inputs = new Map<string, readonly (string | null)[]>();
  const consumers = new Map<string, Set<string>>();
  for (const [id, node] of byId) {
    const operands = stagedById.get(id) ?? canonicalInputs(node, ids);
    inputs.set(id, operands);
    for (const operand of operands) {
      if (operand != null) registerConsumer(consumers, operand, id);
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

/** A reference can move inside its owning JOIN. Its producer remains a separate card. */
export function joinReferenceEdges(
  owners: Iterable<string>,
  graph: JoinTopology
): ReadonlyMap<string, string> {
  const redirects = new Map<string, string>();
  for (const owner of owners) {
    for (const { node } of graph.byId.get(owner)!.children) {
      const producer = referenceProducer(node, graph);
      if (producer != null) redirects.set(node.locator, producer.locator);
    }
  }
  return redirects;
}

function referenceProducer(node: CanvasRelationalTreeNode, graph: JoinTopology) {
  const id = node.relationId;
  if (node.operator !== 'reference' || id == null) return;
  if (graph.consumers.get(id)?.size !== 1) return;
  const inputs = graph.inputs.get(id);
  if (inputs?.length !== 1 || inputs[0] == null) return;
  return graph.byId.get(inputs[0]);
}

export function joinPortLabel(port: number, name: string): string {
  const side = ['L', 'R'][port] ?? String(port + 1);
  return side + ' · ' + name;
}

export function inspectedJoinInput(root: CanvasRelationalTreeNode, node: CanvasRelationalTreeNode) {
  const owner = flattenCanvasRelationalTree(root).find(
    (candidate) =>
      isJoin(candidate) && candidate.children.some((child) => child.node.locator === node.locator)
  );
  return owner?.children.find((child) => child.node.locator === node.locator)?.ordinal;
}
