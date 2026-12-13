/** Project eligible source definitions, instances and direct consumers of the saved canvas. */
import {
  workspaceNodeDefinitionId,
  ConnectedSourceRefSchema,
  SourceObjectColumnSchema,
  type WorkspaceGraphAuthoringNode,
  type WorkspaceGraphAuthoringEdge,
} from '@dvt/contracts';

type Graph = {
  nodes: readonly WorkspaceGraphAuthoringNode[];
  edges: readonly WorkspaceGraphAuthoringEdge[];
};

function bindingTarget(node: WorkspaceGraphAuthoringNode) {
  if (node.pluginId !== 'dvt.warehouse-source' || node.kind !== 'dvt:source') return;
  const ref = ConnectedSourceRefSchema.safeParse(node.metadata?.connectedSourceRef);
  if (!ref.success || !node.path) return;
  const { connectionRef, sourceObjectId } = ref.data;
  return {
    nodeId: node.id,
    name: node.name,
    columns: SourceObjectColumnSchema.array().safeParse(node.metadata?.columns).data,
    consumers: new Set<string>(),
    connectionId: connectionRef.connectionId,
    sourceObjectId,
  };
}
export type BindingTarget = NonNullable<ReturnType<typeof bindingTarget>>;

export function sourceIndex(graph: Graph | undefined) {
  if (!graph) return new Map<string, BindingTarget>();
  const { nodes } = graph;
  const targets = new Map<string, BindingTarget>();
  nodes.forEach((node) => {
    const target = bindingTarget(node);
    if (target) targets.set(node.id, target);
  });
  for (const node of nodes) {
    const definition = workspaceNodeDefinitionId(node);
    if (!definition) continue;
    const source = targets.get(definition);
    if (source) targets.set(node.id, source);
  }
  addConsumers(graph, targets);
  return targets;
}

function addConsumers(graph: Graph, targets: Map<string, BindingTarget>) {
  const names = new Map(graph.nodes.map((node) => [node.id, node.name]));
  for (const edge of graph.edges) {
    const consumer = names.get(edge.targetId);
    if (consumer) targets.get(edge.sourceId)?.consumers.add(consumer);
  }
}
