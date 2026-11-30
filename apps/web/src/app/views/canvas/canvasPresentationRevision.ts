/** Identify the exact cards invalidated by graph or definition changes. */
import { jcsCanonicalize } from '@dvt/crypto';
import { workspaceNodeDefinitionId } from '@dvt/contracts';
import type { CanvasNodePresentationTruth } from '../../components/canvas/canvasNodePresentationTruth.contract';
import type { CanonicalNode } from '../../types/canonical';
import { readCanvasInputBindings } from './canvasInputBindings';
import type { CanvasPresentationQuery } from './canvasNodePresentationBase';
import { canvasNodeQueryMetadata } from './canvasNodeQueryMetadata';

export type PresentationGraph = Pick<CanvasPresentationQuery, 'nodes' | 'edges'>;
export type CanvasPresentationPublication = {
  graph: PresentationGraph;
  values: ReadonlyMap<string, CanvasNodePresentationTruth>;
};
type GraphEdge = PresentationGraph['edges'][number];
const nodeIdentityFields = ['id', 'name', 'kind', 'pluginId', 'role', 'path'] as const;

function sameMetadata(left: CanonicalNode, right: CanonicalNode): boolean {
  if (left.metadata === right.metadata) return true;
  try {
    return (
      jcsCanonicalize(canvasNodeQueryMetadata(left) ?? null) ===
      jcsCanonicalize(canvasNodeQueryMetadata(right) ?? null)
    );
  } catch {
    return false;
  }
}

function sameNode(node: CanonicalNode, next: CanonicalNode): boolean {
  return (
    nodeIdentityFields.every((field) => node[field] === next[field]) &&
    workspaceNodeDefinitionId(node) === workspaceNodeDefinitionId(next) &&
    sameMetadata(node, next)
  );
}

function sameEdge(edge: GraphEdge, next: GraphEdge): boolean {
  return (
    edge.sourceId === next.sourceId &&
    edge.targetId === next.targetId &&
    jcsCanonicalize(readCanvasInputBindings(edge) ?? null) ===
      jcsCanonicalize(readCanvasInputBindings(next) ?? null)
  );
}

export function samePresentationGraph(left: PresentationGraph, right: PresentationGraph): boolean {
  return (
    left.nodes.length === right.nodes.length &&
    left.edges.length === right.edges.length &&
    left.nodes.every((node, position) => sameNode(node, right.nodes[position]!)) &&
    left.edges.every((edge, position) => sameEdge(edge, right.edges[position]!))
  );
}

/** Changes in an edge invalidate its consumer, including when the edge is removed. */
function* changedEntries<T>(
  previous: Map<string, T>,
  current: Map<string, T>,
  matches: (left: T, right: T) => boolean
): Iterable<T> {
  for (const [key, value] of previous) {
    const next = current.get(key);
    if (next === undefined || !matches(value, next)) yield value;
  }
  for (const [key, value] of current) if (!previous.has(key)) yield value;
}

function indexNodes(graph: PresentationGraph) {
  return new Map(graph.nodes.map((node) => [node.id, node]));
}

function indexEdges(graph: PresentationGraph) {
  return new Map(graph.edges.map((edge) => [JSON.stringify([edge.sourceId, edge.targetId]), edge]));
}

function* dependencies(graph: PresentationGraph): Iterable<readonly [string, string]> {
  for (const edge of graph.edges) yield [edge.sourceId, edge.targetId];
  for (const node of graph.nodes) {
    const definition = workspaceNodeDefinitionId(node);
    if (definition != null) yield [definition, node.id];
  }
}

function addDependents(
  affected: Set<string>,
  previous: PresentationGraph,
  current: PresentationGraph
): void {
  const consumers = new Map<string, Set<string>>();
  for (const [producer, consumer] of [...dependencies(previous), ...dependencies(current)]) {
    const targets = consumers.get(producer);
    if (targets) targets.add(consumer);
    else consumers.set(producer, new Set([consumer]));
  }
  // Set iteration visits newly added consumers and terminates even for cyclic dependencies.
  for (const id of affected) consumers.get(id)?.forEach((target) => affected.add(target));
}

export function retainUnchangedCards(
  previous: CanvasPresentationPublication | null,
  graph: PresentationGraph
) {
  if (previous == null) return new Map<string, CanvasNodePresentationTruth>();
  const before = previous.graph;
  const affected = new Set<string>();
  for (const node of changedEntries(indexNodes(before), indexNodes(graph), sameNode))
    affected.add(node.id);
  for (const edge of changedEntries(indexEdges(before), indexEdges(graph), sameEdge))
    affected.add(edge.targetId);
  addDependents(affected, before, graph);
  return new Map([...previous.values].filter(([id]) => !affected.has(id)));
}
