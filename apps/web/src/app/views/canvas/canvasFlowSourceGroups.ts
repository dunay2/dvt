/** Resolve source membership from canonical lineage and fold only complete visible groups. */
import type { Node, Edge } from '@xyflow/react';
import type { CanonicalNode, CanonicalEdge } from '../../types/canonical';
import type { GroupedSource } from '../../plugins/graph/graphNodeColumnContracts';
import type { DbtNodeData } from '../../components/canvas/DbtNodeComponent';

export function indexFlowSourceConsumers(
  nodes: ReadonlyMap<string, CanonicalNode>,
  edges: readonly CanonicalEdge[]
) {
  const consumers = new Map<string, Set<string>>();
  const external = new Set<string>();
  for (const { sourceId, targetId, relation } of edges) {
    external.add(targetId);
    if (nodes.get(sourceId)?.kind !== 'dvt:source') continue;
    if (relation !== 'lineage' || nodes.get(targetId)?.kind !== 'dvt:transform') {
      external.add(sourceId);
      continue;
    }
    const models = consumers.get(sourceId) ?? new Set<string>();
    models.add(targetId);
    consumers.set(sourceId, models);
  }
  for (const id of external) consumers.delete(id);
  return consumers;
}

function sourceRow(source: Node, consumers: number): GroupedSource {
  const { name, onInspectNode } = source.data as DbtNodeData;
  return {
    id: source.id,
    label: name,
    consumers,
    inspect: onInspectNode ? () => onInspectNode(source.id) : undefined,
  };
}

function visibleGroups(nodes: Node[], edges: Edge[]) {
  const visible = new Set(nodes.filter((n) => !n.hidden).map((n) => n.id));
  const blocked = new Set(edges.filter((edge) => edge.selected).map((edge) => edge.source));
  const inputs = new Map<string, GroupedSource[]>();
  const hidden = new Set<string>();
  for (const node of nodes) {
    const targets = node.data.flowConsumers as ReadonlySet<string> | undefined;
    if (!targets || blocked.has(node.id)) continue;
    if (!visible.has(node.id)) continue;
    if (![...targets].every((id) => visible.has(id))) continue;
    hidden.add(node.id);
    const row = sourceRow(node, targets.size);
    for (const id of targets) {
      const rows = inputs.get(id) ?? [];
      rows.push(row);
      inputs.set(id, rows);
    }
  }
  return { inputs, hidden };
}

type DisplayGraph = Readonly<{ nodes: Node[]; edges: Edge[] }>;
export type SourceDisplay = 'group' | 'expanded' | 'default';

export function projectCanvasCompactedSources(
  graph: DisplayGraph,
  mode: SourceDisplay = 'default'
): DisplayGraph {
  if (mode === 'expanded') return graph;
  const { inputs, hidden } =
    mode === 'group'
      ? visibleGroups(graph.nodes, graph.edges)
      : {
          inputs: new Map<string, GroupedSource[]>(),
          hidden: new Set(
            graph.nodes
              .filter((node) => node.data.compactedIntoModel != null)
              .map((node) => node.id)
          ),
        };
  if (hidden.size === 0) return graph;
  return {
    nodes: graph.nodes.map((node) => {
      if (hidden.has(node.id)) return { ...node, hidden: true };
      const groupedSources = inputs.get(node.id);
      return groupedSources ? { ...node, data: { ...node.data, groupedSources } } : node;
    }),
    edges: graph.edges.map((edge) => (hidden.has(edge.source) ? { ...edge, hidden: true } : edge)),
  };
}
