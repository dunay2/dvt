/**
 * Owned concern: project independent Input repair and Output publication interactions.
 * @baseline ADR-0064 / GH-3628: unavailable Output must not erase exact retained Input targets.
 * @decision Project the owning query's Input posture without parsing semantic authority.
 * @consequence Repair reuses existing authorization/CAS, without exposing unavailable Output sources.
 * @version 1.0.0
 */
import type { Node } from '@xyflow/react';
import type { CanonicalNode, CanonicalEdge } from '../../types/canonical';
import {
  canAuthorCanvasColumnMappings,
  readCanvasColumnMappingInputFields,
} from './canvasColumnProjectionAuthority';
import { isDbtCompatibleModel } from './canvasDbtAuthoringModel';
import { isDvtSourceOutputProjectionNode } from './canvasDvtSourceSemanticAuthoring';
import {
  isCanvasNodePresentationTruth,
  type CanvasNodePresentationTruth,
} from '../../components/canvas/canvasNodePresentationTruth.contract';
import {
  projectInteractiveCanvasColumns,
  projectGraphNodeCardInputs,
} from './canvasGraphNodeColumnProjection';
import { resolveCanvasColumnPortDirections } from './canvasColumnHandleIdentity';

type ColumnInteractionContext = {
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  columnFunctionEdges: readonly Pick<CanonicalEdge, 'sourceId' | 'targetId'>[] | undefined;
  readOnlyColumnLineageNodeIds: ReadonlySet<string>;
};

function hasMappingInput(
  target: CanonicalNode,
  { canonicalNodesById, columnFunctionEdges: edges }: ColumnInteractionContext
): boolean {
  if (!edges) return false;
  const resolveNode = (id: string) => canonicalNodesById.get(id);
  return edges.some(({ sourceId, targetId }) => {
    if (targetId !== target.id) return false;
    const sourceNode = resolveNode(sourceId);
    if (!sourceNode) return false;
    return readCanvasColumnMappingInputFields({ sourceNode, edges, resolveNode }).length > 0;
  });
}

const portsByPosture = {
  current: ['target', 'source'],
  'repair-only': ['target'],
  unavailable: [],
} as const;

function modelColumnInteraction(
  node: Node,
  model: CanonicalNode,
  presentation?: CanvasNodePresentationTruth
) {
  const ports = portsByPosture[presentation?.inputBindingPosture ?? 'unavailable'];
  const actions: Node['data'] = ports.length > 0 ? node.data : {};
  return {
    // Reserve the tabs for a configured model while its schema resolves.
    showColumns: node.data.showColumns === true || model.metadata?.transformAuthoring != null,
    inputColumns: presentation == null ? [] : projectGraphNodeCardInputs(presentation, node.id),
    columnPortDirections: ports,
    onMapCanvasInput: actions.onMapCanvasInput,
    onRemoveCanvasInput: actions.onRemoveCanvasInput,
    onColumnPortActivate: actions.onColumnPortActivate,
    onAutomapColumns: undefined,
    onToggleCanvasColumnOutput: undefined,
    onReorderCanvasColumnOutput: undefined,
  };
}

function resourceColumnPorts(
  node: CanonicalNode,
  context: ColumnInteractionContext,
  editable: boolean
) {
  if (editable || context.readOnlyColumnLineageNodeIds.has(node.id)) {
    return resolveCanvasColumnPortDirections(node.role);
  }
  return [];
}

function resourceColumnAccess(
  canonical: CanonicalNode | undefined,
  context: ColumnInteractionContext
) {
  if (!canonical) return { mapping: true, reorder: false, toggle: false, ports: [] };
  const mapping = canonical.role !== 'transform' || canAuthorCanvasColumnMappings(canonical);
  const dbt = isDbtCompatibleModel(canonical);
  const reorder = dbt || isDvtSourceOutputProjectionNode(canonical);
  const toggle = reorder || (mapping && hasMappingInput(canonical, context));
  const ports = resourceColumnPorts(canonical, context, mapping || dbt);
  return { mapping, reorder, toggle, ports };
}

function resourceColumnInteraction(
  node: Node,
  canonical: CanonicalNode | undefined,
  truth: CanvasNodePresentationTruth | undefined,
  context: ColumnInteractionContext
) {
  const unavailable =
    !truth || truth.columns.state === 'pending' || truth.columns.state === 'unavailable';
  const access = unavailable
    ? { mapping: false, reorder: false, toggle: false, ports: [] }
    : resourceColumnAccess(canonical, context);
  return {
    inputColumns: undefined,
    columnPortDirections: access.ports,
    onMapCanvasInput: undefined,
    onRemoveCanvasInput: undefined,
    onColumnPortActivate: access.mapping ? node.data.onColumnPortActivate : undefined,
    onAutomapColumns: access.mapping ? node.data.onAutomapColumns : undefined,
    onToggleCanvasColumnOutput: access.toggle ? node.data.onToggleCanvasColumnOutput : undefined,
    onReorderCanvasColumnOutput: access.reorder ? node.data.onReorderCanvasColumnOutput : undefined,
  };
}

export function projectCanvasNodeColumnInteraction(
  node: Node,
  context: ColumnInteractionContext
): Node {
  const canonical = context.canonicalNodesById.get(node.id);
  const truth = isCanvasNodePresentationTruth(node.data.presentationTruth)
    ? node.data.presentationTruth
    : undefined;
  const nativeModel =
    canonical?.pluginId === 'dvt' &&
    canonical.kind === 'dvt:transform' &&
    !isDbtCompatibleModel(canonical);
  const interaction = nativeModel
    ? modelColumnInteraction(node, canonical, truth)
    : resourceColumnInteraction(node, canonical, truth, context);
  return {
    ...node,
    data: {
      ...node.data,
      columns: projectInteractiveCanvasColumns(node, context.canonicalNodesById),
      expressionInputColumns: [],
      onApplyCanvasStructuredField: undefined,
      onAddCanvasCalculatedColumn: undefined,
      ...interaction,
    },
  };
}
