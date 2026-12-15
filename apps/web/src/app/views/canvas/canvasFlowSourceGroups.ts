/** Fold complete visible Flow groups without changing the saved graph. */
import type { Node, Edge } from '@xyflow/react';
import type { GroupedSource } from '../../plugins/graph/graphNodeColumnContracts';
import type { DbtNodeData } from '../../components/canvas/DbtNodeComponent';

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

function fileSourceControl(node: Node, active: boolean, toggle?: () => void): Node {
  if (!node.data.canCompactSources || !toggle) return node;
  const data = node.data as DbtNodeData;
  return {
    ...node,
    data: { ...data, inputResources: { ...data.inputResources, compaction: { active, toggle } } },
  };
}

function projectFileSources(
  graph: DisplayGraph,
  active: boolean,
  toggle?: () => void
): DisplayGraph {
  const owners = graph.nodes.filter((node) => node.data.compactedIntoModel != null);
  if (!owners.length && !graph.nodes.some((node) => node.data.canCompactSources)) return graph;
  const hidden = new Set(active ? owners.map((node) => node.id) : []);
  return foldSources(graph, hidden, (node) => fileSourceControl(node, active, toggle));
}

function foldSources(
  graph: DisplayGraph,
  hidden: ReadonlySet<string>,
  present: (node: Node) => Node
): DisplayGraph {
  return {
    nodes: graph.nodes.map((node) =>
      hidden.has(node.id) ? { ...node, hidden: true } : present(node)
    ),
    edges: graph.edges.map((edge) => (hidden.has(edge.source) ? { ...edge, hidden: true } : edge)),
  };
}

export function projectCanvasCompactedSources(
  graph: DisplayGraph,
  mode: SourceDisplay = 'default',
  toggleFileSources?: () => void
): DisplayGraph {
  if (mode !== 'group') return projectFileSources(graph, mode === 'default', toggleFileSources);
  const { inputs, hidden } = visibleGroups(graph.nodes, graph.edges);
  if (hidden.size === 0) return graph;
  return foldSources(graph, hidden, (node) => {
    const groupedSources = inputs.get(node.id);
    return groupedSources ? { ...node, data: { ...node.data, groupedSources } } : node;
  });
}
