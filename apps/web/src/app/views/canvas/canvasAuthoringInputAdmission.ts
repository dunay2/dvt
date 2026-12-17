/** Admit physical source occurrences with the first Model in the same graph transaction. */
import type { Edge, Node } from '@xyflow/react';
import type { PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import { getPluginPortMap } from '../../plugins/registry';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasAuthoringNodeCreationPolicy } from './canvasGraphHandlerContracts';
import { createConnection } from './canvasConnectionAggregate';
import { canvasDraftSession } from './canvasDraftSession';
import { mapCanvasEdgesToDraftEdges } from './canvasGraphChangeRuntime';
import {
  resolveCanvasNodeAdmissionTransaction,
  type CanvasNodeAdmissionTransaction,
} from './canvasNodeAdmissionTransaction';
import { createCanvasNodeInstance } from './canvasNodeInstance';
import { resolveCanvasPhysicalCompositionInput } from './canvasPhysicalCompositionInput';
import { canvasViewCopy } from './copy';

type AdmittedModel = Extract<CanvasNodeAdmissionTransaction, { outcome: 'added' }>;

type InputAdmission = Readonly<{
  model: AdmittedModel;
  sourceDefinitionIds: readonly string[];
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  allowsCanonicalNode: (node: CanonicalNode) => boolean;
  pluginPortMap: PluginPortMap;
  columnLevelLineageEnabled: boolean;
}>;

function sourceDefinitions({
  sourceDefinitionIds,
  canonicalNodesById,
  allowsCanonicalNode,
  model,
}: InputAdmission) {
  const definitions: CanonicalNode[] = [];
  for (const id of new Set(sourceDefinitionIds)) {
    const node = canonicalNodesById.get(id);
    if (node?.definitionId != null) return null;
    if (node == null || !allowsCanonicalNode(node)) return null;
    if (
      resolveCanvasPhysicalCompositionInput(node, {
        sourceId: id,
        targetId: model.canonicalNode.id,
      }) == null
    )
      return null;
    definitions.push(node);
  }
  return definitions;
}

function inputPosition(modelCard: Node, index: number) {
  return { x: modelCard.position.x - 400, y: modelCard.position.y + index * 160 };
}

function admitCanvasAuthoringInputs(args: InputAdmission) {
  const { model, pluginPortMap, columnLevelLineageEnabled } = args;
  if (model.canonicalNode.kind !== 'dvt:transform') return null;
  const definitions = sourceDefinitions(args);
  if (definitions == null) return null;
  const modelCard = model.nodes.at(-1)!;
  const names = new Set(model.nodes.map((node) => node.data.name));
  const canonicalNodesById = new Map([[model.canonicalNode.id, model.canonicalNode]]);
  let { draftSession, nodes } = model;
  let edges: Edge[] = [];
  for (const [index, definition] of definitions.entries()) {
    const source = createCanvasNodeInstance(definition, names);
    names.add(source.name);
    const transaction = resolveCanvasNodeAdmissionTransaction({
      canonicalNode: source,
      draftSession,
      existingNodes: nodes,
      position: inputPosition(modelCard, index),
      columnLevelLineageEnabled,
    });
    if (transaction.outcome !== 'added') return null;
    canonicalNodesById.set(source.id, source);
    const connection = createConnection({
      canonicalNodesById,
      edges,
      pluginPortMap,
      connection: {
        source: source.id,
        target: model.canonicalNode.id,
        sourceHandle: null,
        targetHandle: null,
      },
    });
    if (connection.outcome !== 'added') return null;
    edges = connection.nextEdges;
    ({ draftSession, nodes } = transaction);
  }
  return {
    nodes,
    edges,
    canonicalNode: model.canonicalNode,
    draftSession: canvasDraftSession.workingSet.replaceEdges(draftSession, [
      ...draftSession.workingSet.visibleEdges,
      ...mapCanvasEdgesToDraftEdges(edges),
    ]),
  };
}

export function resolveCanvasAuthoringNodeWithInputs({
  policy,
  admission,
  canonicalNodesById,
  sourceDefinitionIds,
}: Readonly<{
  policy: CanvasAuthoringNodeCreationPolicy;
  admission: Omit<
    Parameters<typeof resolveCanvasNodeAdmissionTransaction>[0],
    'columnLevelLineageEnabled'
  >;
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  sourceDefinitionIds: readonly string[];
}>) {
  const { columnLevelLineageEnabled, allowsCanonicalNode } = policy;
  if (!allowsCanonicalNode(admission.canonicalNode))
    return {
      outcome: 'rejected' as const,
      reason: canvasViewCopy.nodeKindUnavailableForCanvasMessage,
    };
  const model = resolveCanvasNodeAdmissionTransaction({ ...admission, columnLevelLineageEnabled });
  if (model.outcome === 'noop') return { outcome: 'rejected' as const, reason: model.reason };
  const connected = admitCanvasAuthoringInputs({
    model,
    sourceDefinitionIds,
    canonicalNodesById,
    allowsCanonicalNode,
    columnLevelLineageEnabled,
    pluginPortMap: getPluginPortMap(),
  });
  return connected == null
    ? { outcome: 'rejected' as const, reason: canvasViewCopy.dependencyCreationFailedMessage }
    : { ...connected, outcome: 'applied' as const };
}
