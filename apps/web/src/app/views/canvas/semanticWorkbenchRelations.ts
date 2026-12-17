/** Build the flat canonical relation/expression graph; layout belongs to its consumer. */
import { relationNode } from './semanticWorkbenchRelationNode';
import type { Node } from '@xyflow/react';
import type { Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  indexSubstraitRelations,
  type SubstraitDocument,
  type SubstraitRelationIndex,
} from '@dvt/substrait-analysis';
import type {
  SemanticWorkbenchGraph,
  SemanticWorkbenchNodeData,
} from './semanticWorkbenchProjection';
import { createSemanticExpressionProjector } from './semanticExpressionGraphProjection';
import { relationAnchor } from './canvasRelationalTraversal';
import { createCanvasSemanticFieldNames, predicateInputNames } from './canvasSemanticFieldNames';
import { expressionsOwnedByRelation } from './semanticWorkbenchRelationMetadata';
import { projectSemanticRelationDetails } from './semanticRelationDetailProjection';
import { relationOutputMapping } from './canvasRelationOutputBindings';

function workbenchIndex(draft: SubstraitDocument) {
  const result = indexSubstraitRelations(draft);
  if (!result.ok) throw result.error;
  return result.index;
}

export function projectSemanticWorkbenchRelations(
  draft: SubstraitDocument,
  root: Rel,
  transformNodeId: string,
  index: SubstraitRelationIndex = workbenchIndex(draft)
): SemanticWorkbenchGraph {
  const visited = new Map<Rel, string>();
  const relationFieldNames = createCanvasSemanticFieldNames(draft);
  const relationIdByAnchor = index.byAnchor;
  const nodes: Node<SemanticWorkbenchNodeData>[] = [];
  const edges: SemanticWorkbenchGraph['edges'] = [];
  let sequence = 0;
  let relationCount = 0;
  let detailCount = 0;
  const expressionProjector = createSemanticExpressionProjector({
    plan: draft.plan,
    nodes,
    edges,
    nextId,
  });
  const { addExpression, describeExpression } = expressionProjector;

  function nextId(prefix: string): string {
    sequence += 1;
    return `${prefix}-${sequence}`;
  }

  function describeInputs(rel: Rel, id: string) {
    const entry = index.relations.get(id)!;
    const parents = entry.inputs.map((input) => index.relations.get(input)!);
    const inputs = parents.map((parent) => parent.relation);
    const expressionFields =
      rel.relType.case === 'filter' && parents[0]?.inputs.length === 2
        ? predicateInputNames(parents[0], index)
        : inputs.flatMap((input) => relationFieldNames(input, rel.relType.case === 'join'));
    return { inputs, expressionFields };
  }

  function addRelation(rel: Rel): string {
    const existing = visited.get(rel);
    if (existing != null) return existing;
    relationCount += 1;
    const anchor = relationAnchor(rel);
    const id = relationIdByAnchor.get(anchor ?? -1);
    if (id == null) throw new Error(`Relation outside the indexed model ${transformNodeId}`);
    visited.set(rel, id);
    const { inputs, expressionFields } = describeInputs(rel, id);
    const outputFields = relationFieldNames(rel);
    const ownedExpressions = expressionsOwnedByRelation(rel);
    const expression =
      ownedExpressions[0] == null
        ? undefined
        : describeExpression(ownedExpressions[0], expressionFields);
    nodes.push(relationNode({ rel, id, expression, inputs, outputFields }));
    connectInputs(id, rel, inputs);
    attachExpressions(id, rel, expressionFields, ownedExpressions);
    detailCount += projectSemanticRelationDetails({
      relation: rel,
      relationId: id,
      fields: expressionFields,
      plan: draft.plan,
      nodes,
      edges,
      nextId,
      addExpression,
    });
    return id;
  }

  function connectInputs(id: string, rel: Rel, inputs: readonly Rel[]): void {
    for (const [inputIndex, input] of inputs.entries()) {
      const inputId = addRelation(input);
      edges.push({
        id: nextId('edge'),
        source: inputId,
        target: id,
        sourceHandle: 'out',
        targetHandle: rel.relType.case === 'join' ? (inputIndex === 0 ? 'left' : 'right') : 'in',
        type: 'smoothstep',
        data: { semanticEdgeKind: 'relation' },
        style: { stroke: '#4f8cff', strokeWidth: 1.5 },
      });
    }
  }

  function attachExpressions(
    id: string,
    rel: Rel,
    expressionFields: readonly string[],
    ownedExpressions: ReturnType<typeof expressionsOwnedByRelation>
  ): void {
    for (const [expressionOrdinal, ownedExpression] of ownedExpressions.entries()) {
      const expressionId = addExpression(
        ownedExpression,
        expressionFields,
        rel.relType.case === 'join' ? { joinRelationId: id } : undefined
      );
      if (rel.relType.case === 'project') {
        bindProjection({
          id,
          rel,
          expressionId,
          expressionOrdinal,
          inputCount: expressionFields.length,
        });
      }
      edges.push({
        id: nextId('edge'),
        source: expressionId,
        target: id,
        type: 'smoothstep',
        data: { semanticEdgeKind: 'expression' },
        style: { stroke: '#10b981', strokeWidth: 1.4 },
      });
    }
  }

  function bindProjection({
    id,
    rel,
    expressionId,
    expressionOrdinal,
    inputCount,
  }: Readonly<{
    id: string;
    rel: Rel;
    expressionId: string;
    expressionOrdinal: number;
    inputCount: number;
  }>): void {
    const mapping = relationOutputMapping(rel, inputCount + expressionsOwnedByRelation(rel).length);
    const outputOrdinal = mapping.indexOf(inputCount + expressionOrdinal);
    const field = draft.sidecar.fields.find(
      (item) =>
        item.relationId === id && item.parentFieldId == null && item.outputOrdinal === outputOrdinal
    );
    const expressionNode = nodes.find((item) => item.id === expressionId);
    if (expressionNode != null)
      expressionNode.data = {
        ...expressionNode.data,
        projectExpressionOrdinal: expressionOrdinal,
        ...(field == null ? {} : { fieldReference: { fieldId: field.fieldId, relationId: id } }),
      };
  }

  const relationId = addRelation(root);
  return {
    nodes,
    edges,
    relationCount,
    expressionCount: expressionProjector.count + detailCount,
    relationId,
  };
}
