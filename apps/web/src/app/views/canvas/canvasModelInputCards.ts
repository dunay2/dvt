/** Project resolved dbt lineage into Model input cards and compactable Source placements. */
import type { Edge, Node } from '@xyflow/react';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type {
  GraphNodeInputResource,
  GraphNodeInputResourceView,
} from '../../plugins/graph/graphNodeColumnContracts';
import type { DbtNodeData } from '../../components/canvas/DbtNodeComponent';
import { readCanvasNodeColumns } from './canvasColumnMappingModel';
import { isDbtCompatibleModel } from './canvasDbtAuthoringModel';

function isFileDbtModel(node: CanonicalNode): boolean {
  return isDbtCompatibleModel(node) && node.metadata?.authority === 'dbt-project-files';
}

type CardInputProjection = Readonly<{
  inputsByModelId: ReadonlyMap<string, readonly GraphNodeInputResource[]>;
  referencedInputs?: ReadonlyMap<string, readonly GraphNodeInputResource[]>;
  compactSourceOwner: ReadonlyMap<string, string>;
  protectedSources: ReadonlySet<string>;
  compaction: GraphNodeInputResourceView['compaction'];
}>;

function compactCanvasSource(node: Node, projection: CardInputProjection): Node {
  if (projection.compaction?.active !== true || node.selected === true) return node;
  if (projection.protectedSources.has(node.id)) return node;
  const owner = projection.compactSourceOwner.get(node.id);
  if (owner == null) return node;
  return { ...node, data: { ...node.data, compactedIntoModel: owner } };
}

export function projectCanvasModelInputNodes(
  nodes: Node[],
  projection: CardInputProjection
): Node[] {
  const { inputsByModelId, referencedInputs, compactSourceOwner, compaction } = projection;
  const owners = new Set(compactSourceOwner.values());
  return nodes.map((node) => {
    const data = node.data as DbtNodeData;
    const uniqueId = data.metadata?.dbtUniqueId;
    const definitionId = typeof uniqueId === 'string' ? uniqueId : node.id;
    const resources = inputsByModelId.get(definitionId) ?? referencedInputs?.get(node.id);
    if (resources != null) {
      const inputResources: GraphNodeInputResourceView = {
        resources,
        compaction: owners.has(node.id) ? compaction : undefined,
      };
      return { ...node, data: { ...data, showColumns: true, inputResources } };
    }
    return compactCanvasSource(node, projection);
  });
}

function inputResource(node: CanonicalNode): GraphNodeInputResource {
  const namespace = node.metadata?.sourceName ?? node.metadata?.packageName;
  return {
    id: node.id,
    label: typeof namespace === 'string' ? `${namespace}.${node.name}` : node.name,
    kind: node.kind,
    columns: readCanvasNodeColumns(node),
  };
}

export function indexCanvasModelInputCards(
  nodes: readonly CanonicalNode[],
  edges: readonly CanonicalEdge[]
) {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const filesById = new Map(nodes.filter(isFileDbtModel).map((node) => [node.id, node]));
  const inputsByModelId = new Map<string, Map<string, GraphNodeInputResource>>();
  const sourceDegree = new Map<string, number>();
  const sourceDestinations = new Map<string, string>();
  for (const { sourceId, targetId, relation } of edges) {
    sourceDegree.set(sourceId, (sourceDegree.get(sourceId) ?? 0) + 1);
    sourceDegree.set(targetId, (sourceDegree.get(targetId) ?? 0) + 1);
    if (relation !== 'lineage' || !filesById.has(targetId)) continue;
    const source = nodesById.get(sourceId);
    if (source == null) continue;
    const inputs = inputsByModelId.get(targetId) ?? new Map<string, GraphNodeInputResource>();
    if (!inputs.has(sourceId)) inputs.set(sourceId, inputResource(source));
    inputsByModelId.set(targetId, inputs);
    if (source.role === 'input') sourceDestinations.set(sourceId, targetId);
  }
  return {
    inputsByModelId: new Map(
      [...filesById.keys()].map((id) => [id, [...(inputsByModelId.get(id)?.values() ?? [])]])
    ),
    compactSourceOwner: new Map(
      [...sourceDestinations].filter(([sourceId]) => sourceDegree.get(sourceId) === 1)
    ),
  };
}

export function projectCanvasCompactedSources(graph: Readonly<{ nodes: Node[]; edges: Edge[] }>): {
  nodes: Node[];
  edges: Edge[];
} {
  const hidden = new Set(
    graph.nodes.filter((node) => node.data.compactedIntoModel != null).map((node) => node.id)
  );
  if (hidden.size === 0) return graph;
  return {
    nodes: graph.nodes.map((node) => (hidden.has(node.id) ? { ...node, hidden: true } : node)),
    edges: graph.edges.map((edge) => (hidden.has(edge.source) ? { ...edge, hidden: true } : edge)),
  };
}
