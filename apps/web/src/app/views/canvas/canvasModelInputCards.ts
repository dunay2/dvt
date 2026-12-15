/** Project resolved lineage into Model input cards and compactable Source placements. */
import { indexFlowSourceConsumers } from './canvasFlowSourceGroups';
import type { Node } from '@xyflow/react';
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
  flowSourceConsumers: ReadonlyMap<string, ReadonlySet<string>>;
  compactSourceOwner: ReadonlyMap<string, string>;
  protectedSources: ReadonlySet<string>;
  compaction: GraphNodeInputResourceView['compaction'];
}>;

function compactCanvasSource(node: Node, projection: CardInputProjection): Node {
  if (!projection.compaction || node.selected) return node;
  if (projection.protectedSources.has(node.id)) return node;
  const flowConsumers = projection.flowSourceConsumers.get(node.id);
  if (!flowConsumers) return node;
  const compactedIntoModel = projection.compaction.active
    ? projection.compactSourceOwner.get(node.id)
    : undefined;
  return { ...node, data: { ...node.data, flowConsumers, compactedIntoModel } };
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
  const flowSourceConsumers = indexFlowSourceConsumers(nodesById, edges);
  for (const { sourceId, targetId, relation } of edges) {
    if (relation !== 'lineage' || !filesById.has(targetId)) continue;
    const source = nodesById.get(sourceId);
    if (source == null) continue;
    const inputs = inputsByModelId.get(targetId) ?? new Map<string, GraphNodeInputResource>();
    if (!inputs.has(sourceId)) inputs.set(sourceId, inputResource(source));
    inputsByModelId.set(targetId, inputs);
  }
  return {
    inputsByModelId: new Map(
      [...filesById.keys()].map((id) => [id, [...(inputsByModelId.get(id)?.values() ?? [])]])
    ),
    flowSourceConsumers,
    compactSourceOwner: fileSourceOwners(flowSourceConsumers, filesById),
  };
}

function fileSourceOwners(
  consumers: ReadonlyMap<string, ReadonlySet<string>>,
  files: ReadonlyMap<string, CanonicalNode>
): ReadonlyMap<string, string> {
  const owners = new Map<string, string>();
  for (const [id, targets] of consumers) {
    if (targets.size !== 1) continue;
    const [target] = targets;
    if (target && files.has(target)) owners.set(id, target);
  }
  return owners;
}
