/** Replace only the selected composition; consumers and operand subtrees remain canonical. */
import {
  cloneLocalRelation,
  readRelationStructure,
  SubstraitAnalysisError,
} from '@dvt/substrait-analysis';
import type { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import {
  isCanvasSetOperation,
  type CanvasRelationalOperation,
  type CanvasSetOperation,
} from './canvasRelationalOperationChoices';
import { isCanvasJoinOperation, toSubstraitJoinType } from './canvasRelationalTreeJoinType';
import { changeSelectedJoinType } from './canvasSelectedJoinType';
import { createCanonicalComposition } from './canvasCanonicalComposition';
import { commitSelectedRelation } from './canvasCommitSelectedRelation';
import { sourceSetOperations } from './canvasSourceSet';
import { suggestCanvasJoinPredicate } from './canvasSelectedJoin';

type CompositionReplacement = Readonly<{
  relationId: string;
  expectedRevision: number;
  operation: CanvasRelationalOperation;
  signal?: AbortSignal;
}>;

type SelectedRelation = ReturnType<CanvasRelationAnalysisSession['locate']>;

function canReplaceComposition(kind: SelectedRelation['relation']['relType']['case']): boolean {
  return kind === 'join' || kind === 'cross' || kind === 'set';
}

function replaceSetOperation(target: SelectedRelation, operation: CanvasSetOperation) {
  const relation = cloneLocalRelation(
    target.relation,
    readRelationStructure(target.relation).inputs
  );
  if (relation.relType.case !== 'set') throw new Error('Expected SET relation.');
  relation.relType.value.op = sourceSetOperations[operation];
  return {
    relation,
    binding: { ...target.binding, displayName: operation },
    fields: target.fields,
  };
}

async function buildCompositionReplacement(
  session: CanvasRelationAnalysisSession,
  target: SelectedRelation,
  request: CompositionReplacement
) {
  const inputs = target.inputs.map((id) => session.locate(id, request.expectedRevision));
  const schemas = await Promise.all(target.inputs.map((id) => session.query(id, request.signal)));
  const predicate = isCanvasJoinOperation(request.operation)
    ? suggestCanvasJoinPredicate(schemas)
    : undefined;
  return createCanonicalComposition({
    plan: target.plan,
    inputs,
    schemas: schemas.map((schema) => schema.fields),
    binding: { ...target.binding, displayName: request.operation },
    operation: request.operation,
    previousFields: target.fields,
    ...(predicate == null ? {} : { predicate }),
  });
}

export async function replaceSelectedComposition(
  session: CanvasRelationAnalysisSession,
  request: CompositionReplacement
) {
  const target = session.locate(request.relationId, request.expectedRevision);
  const kind = target.relation.relType.case;
  if (!canReplaceComposition(kind))
    throw new SubstraitAnalysisError(
      'invalid_binding',
      'Select the composition to replace.',
      request.relationId
    );
  if (kind === 'join' && isCanvasJoinOperation(request.operation))
    return changeSelectedJoinType(session, {
      ...request,
      joinType: toSubstraitJoinType(request.operation),
    });
  const replacement =
    kind === 'set' && isCanvasSetOperation(request.operation)
      ? replaceSetOperation(target, request.operation)
      : await buildCompositionReplacement(session, target, request);
  return commitSelectedRelation(session, {
    ...request,
    intent: 'edit',
    replacement,
    extensions: 'extensions' in replacement ? replacement.extensions : undefined,
  });
}
