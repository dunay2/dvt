/** Query replacement admission from cached operand schemas, using the canonical schema rules. */
import { create } from '@bufbuild/protobuf';
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  deriveOperatorSchema,
  SubstraitAnalysisError,
  type IndexedRelation,
  type RelationAnalysisResult,
} from '@dvt/substrait-analysis';
import type { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { postgresOutputType } from '@dvt/postgres-projection';
import { haveComparableTypes } from './canvasComparableTypes';
import { sourceSetOperations } from './canvasSourceSet';
import {
  isCanvasSetOperation,
  resolveCanvasRelationalOperationChoices,
  type CanvasOperationFacts,
} from './canvasRelationalOperationChoices';

function availableSetOperations(
  target: IndexedRelation,
  schemas: readonly RelationAnalysisResult['fields'][]
): CanvasOperationFacts['sets'] {
  return Object.fromEntries(
    Object.entries(sourceSetOperations).map(([operation, op]) => {
      try {
        deriveOperatorSchema(
          { ...target, relation: create(RelSchema, { relType: { case: 'set', value: { op } } }) },
          schemas
        );
        return [operation, true];
      } catch (error) {
        if (!(error instanceof SubstraitAnalysisError)) throw error;
        return [operation, false];
      }
    })
  );
}

export async function queryCompositionChoices(
  session: CanvasRelationAnalysisSession,
  {
    relationId,
    revision,
    readOnly,
    signal,
  }: Readonly<{
    relationId: string;
    revision: number;
    readOnly: boolean;
    signal?: AbortSignal;
  }>
) {
  const target = session.locate(relationId, revision);
  const variant = target.relation.relType;
  if (!['join', 'cross', 'set'].some((kind) => kind === variant.case)) return [];
  const inputs = await Promise.all(target.inputs.map((id) => session.query(id, signal)));
  const schemas = inputs.map((input) => input.fields);
  signal?.throwIfAborted();
  session.locate(relationId, revision);
  const [left = [], right = []] = schemas.map((fields) =>
    fields.map((field) => postgresOutputType(field.type))
  );
  return resolveCanvasRelationalOperationChoices({
    readOnly,
    inputCount: inputs.length,
    sameConnection: true,
    completeSchema: schemas.every((fields) => fields.length > 0),
    comparableFields: haveComparableTypes(left, right),
    predicateAvailable: variant.case === 'join' && variant.value.expression != null,
    sets: availableSetOperations(target, schemas),
  }).map((choice) =>
    inputs.length === 2 || isCanvasSetOperation(choice.operation)
      ? choice
      : {
          ...choice,
          selectable: false,
          availability: 'semantically-unavailable' as const,
        }
  );
}
