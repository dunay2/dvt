/** Project resolved lineage into Model input cards and compactable Source placements. */
import { distinguishRelationLabels } from './canvasRelationLabels';
import { indexFlowSourceMembership } from './canvasFlowSourceMembership';
import {
  projectWorkspaceNodeInstanceEdges,
  workspaceNodeDefinitionId,
  WorkspaceNodeInstanceError,
} from '@dvt/contracts';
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
  inspectedId?: string;
  showLineage: boolean;
}>;

function compactCanvasSource(node: Node, projection: CardInputProjection): Node {
  if (node.selected) return node;
  if (projection.protectedSources.has(node.id)) return node;
  const flowConsumers = projection.flowSourceConsumers.get(node.id);
  if (!flowConsumers) return node;
  const compactedIntoModel =
    projection.showLineage || projection.inspectedId === node.id
      ? undefined
      : projection.compactSourceOwner.get(node.id);
  return { ...node, data: { ...node.data, flowConsumers, compactedIntoModel } };
}

export function projectCanvasModelInputNodes(
  nodes: Node[],
  projection: CardInputProjection
): Node[] {
  const { inputsByModelId, referencedInputs, compactSourceOwner, showLineage } = projection;
  const owners = new Set(compactSourceOwner.values());
  return nodes.map((node) => {
    const data = node.data as DbtNodeData;
    const uniqueId = data.metadata?.dbtUniqueId;
    const definitionId = typeof uniqueId === 'string' ? uniqueId : node.id;
    const resources = inputsByModelId.get(definitionId) ?? referencedInputs?.get(node.id);
    if (resources != null) {
      const inputResources: GraphNodeInputResourceView = { resources };
      const canCompactSources = !showLineage && owners.has(node.id);
      return { ...node, data: { ...data, showColumns: true, inputResources, canCompactSources } };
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

// During a document transition the visible subset may not contain the definition yet.
function effectiveInputs(
  nodes: ReadonlyMap<string, CanonicalNode>,
  edges: readonly CanonicalEdge[]
): readonly CanonicalEdge[] {
  const ready = [...nodes.values()].filter((node) => {
    const id = workspaceNodeDefinitionId(node);
    return id == null || nodes.has(id);
  });
  try {
    return projectWorkspaceNodeInstanceEdges(ready, edges);
  } catch (error) {
    if (error instanceof WorkspaceNodeInstanceError) return edges;
    throw error;
  }
}

export function indexCanvasModelInputCards(
  nodes: readonly CanonicalNode[],
  edges: readonly CanonicalEdge[]
) {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const filesById = new Map(nodes.filter(isFileDbtModel).map((node) => [node.id, node]));
  const inputsByModelId = new Map<string, Map<string, GraphNodeInputResource>>();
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
      [...filesById.keys()].map((id) => [
        id,
        distinguishRelationLabels(
          [...(inputsByModelId.get(id)?.values() ?? [])],
          (item) => item.id
        ),
      ])
    ),
    ...indexFlowSourceMembership(nodesById, effectiveInputs(nodesById, edges), filesById),
  };
}
