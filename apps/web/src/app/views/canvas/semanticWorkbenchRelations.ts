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
import { createCanvasSemanticFieldNames } from './canvasSemanticFieldNames';
import { relationInputs, expressionsOwnedByRelation } from './semanticWorkbenchRelationMetadata';
import { projectSemanticRelationDetails } from './semanticRelationDetailProjection';
import { relationOutputMapping } from './canvasRelationOutputBindings';

function workbenchInputs(
  draft: SubstraitDocument,
  index?: SubstraitRelationIndex
): typeof relationInputs {
  if (draft.plan.relations.length === 1) return relationInputs;
  const result = index == null ? indexSubstraitRelations(draft) : { ok: true as const, index };
  if (!result.ok) throw result.error;
  const { relations } = result.index;
  const inputs = new Map(
    [...relations.values()].map((entry) => [
      entry.relation,
      entry.inputs.map((id) => relations.get(id)!.relation),
    ])
  );
  return (rel: Rel): readonly Rel[] => inputs.get(rel) ?? relationInputs(rel);
}

export function projectSemanticWorkbenchRelations(
  draft: SubstraitDocument,
  root: Rel,
  transformNodeId: string,
  index?: SubstraitRelationIndex
): SemanticWorkbenchGraph {
  const inputsOf = workbenchInputs(draft, index);
  const visited = new Map<Rel, string>();
  const relationFieldNames = createCanvasSemanticFieldNames(draft);
  const relationIdByAnchor = new Map(
    draft.sidecar.relations.map((binding) => [binding.relAnchor, binding.relationId] as const)
  );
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

  function addRelation(rel: Rel): string {
    const existing = visited.get(rel);
    if (existing != null) return existing;
    relationCount += 1;
    const anchor = relationAnchor(rel);
    const relationId = anchor == null ? null : relationIdByAnchor.get(anchor);
    const id = relationId ?? nextId('relation');
    visited.set(rel, id);
    const inputs = inputsOf(rel);
    const outputFields = relationFieldNames(rel);
    const expressionFields = inputs.flatMap((input) =>
      relationFieldNames(input, rel.relType.case === 'join')
    );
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

  addRelation(root);
  const rootRelationAnchor = relationAnchor(root);
  const relationId =
    rootRelationAnchor == null
      ? transformNodeId
      : (relationIdByAnchor.get(rootRelationAnchor) ?? transformNodeId);
  return {
    nodes,
    edges,
    relationCount,
    expressionCount: expressionProjector.count + detailCount,
    relationId,
  };
}
