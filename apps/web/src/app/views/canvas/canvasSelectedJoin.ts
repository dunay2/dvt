/** Query one JoinRel from the existing analysis session, never a shape-specific plan reader. */
import { SubstraitAnalysisError, type RelationAnalysisResult } from '@dvt/substrait-analysis';
import type { DvtSubstraitJoinDataType } from '@dvt/postgres-projection';
import { inspectJoinConditionChain } from './canvasDvtSubstraitJoinConditionInspection';
import { mapDvtSubstraitJoinConditionOperands } from './canvasDvtSubstraitJoinCondition';
import type { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { createCanvasFieldAliasLabels } from './canvasFieldAliasLabels';
import type { DvtSubstraitFieldBindingV1 } from '@dvt/contracts';
import { resolveCanvasDvtJoinFieldPair } from './canvasDvtJoinTypeAdmission';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

export type JoinInputField = Readonly<{
  fieldId: string;
  label: string;
  inputIndex: number;
  ordinal: number;
  type: Type;
}>;

export type JoinConditionField = JoinInputField & Readonly<{ dataType: DvtSubstraitJoinDataType }>;

export function conditionDataType(kind: string | undefined): DvtSubstraitJoinDataType | null {
  return kind === 'string' ||
    kind === 'bool' ||
    kind === 'i64' ||
    kind === 'fp64' ||
    kind === 'precisionTimestampTz'
    ? kind
    : null;
}

export function joinInputFields(
  inputs: readonly Pick<RelationAnalysisResult, 'bindings' | 'fields'>[],
  label: (field: DvtSubstraitFieldBindingV1, inputIndex: number) => string
): readonly JoinInputField[] {
  let offset = 0;
  return inputs.flatMap((input, inputIndex) => {
    const fields = input.bindings.flatMap((field) => {
      if (field.parentFieldId != null) return [];
      const schema = input.fields[field.outputOrdinal];
      return schema == null
        ? []
        : [
            {
              fieldId: field.fieldId,
              label: label(field, inputIndex),
              inputIndex,
              ordinal: offset + field.outputOrdinal,
              type: schema.type,
            },
          ];
    });
    offset += input.fields.length;
    return fields;
  });
}

function comparisonFields(fields: readonly JoinInputField[]): readonly JoinConditionField[] {
  return fields.flatMap((field) => {
    const dataType = conditionDataType(field.type.kind.case);
    return dataType == null ? [] : [{ ...field, dataType }];
  });
}

export function joinConditionFields(
  inputs: Parameters<typeof joinInputFields>[0],
  label: Parameters<typeof joinInputFields>[1]
): readonly JoinConditionField[] {
  return comparisonFields(joinInputFields(inputs, label));
}

export function suggestCanvasJoinPredicate(
  inputs: readonly Pick<RelationAnalysisResult, 'bindings' | 'fields'>[]
): Readonly<{ leftFieldId: string; rightFieldId: string }> | undefined {
  const fields = joinConditionFields(inputs, (field) => field.displayName ?? field.fieldId);
  const options = (port: number) =>
    fields
      .filter((field) => field.inputIndex === port)
      .map(({ label, dataType, fieldId }) => ({ name: label, joinDataType: dataType, fieldId }));
  const pair = resolveCanvasDvtJoinFieldPair(options(0), options(1));
  if (pair != null) return { leftFieldId: pair.left.fieldId, rightFieldId: pair.right.fieldId };
}

function selectedJoinLabels(
  session: CanvasRelationAnalysisSession,
  target: ReturnType<CanvasRelationAnalysisSession['locate']>,
  revision: number
) {
  const locations = new Map([[target.binding.relationId, target]]);
  const locate = (id: string) => {
    const cached = locations.get(id);
    if (cached != null) return cached;
    const location = session.locate(id, revision);
    locations.set(id, location);
    return location;
  };
  return createCanvasFieldAliasLabels(
    (field) =>
      field.sourceFieldId == null
        ? undefined
        : locate(field.relationId)
            .inputs.flatMap((id) => locate(id).fields)
            .find((source) => source.fieldId === field.sourceFieldId),
    (id) => locate(id).binding.displayName
  );
}

function bindJoinConditions(
  inspected: ReturnType<typeof inspectJoinConditionChain>,
  fields: readonly JoinConditionField[]
) {
  if (inspected == null) return null;
  const byOrdinal = new Map(fields.map((field) => [field.ordinal, field]));
  const mapped = inspected.map((condition) =>
    mapDvtSubstraitJoinConditionOperands(condition, (operand) => {
      if (operand.kind === 'function') return null;
      if (operand.kind === 'literal') return operand;
      const binding = byOrdinal.get(operand.ordinal);
      return binding == null ? null : { kind: 'field' as const, sourceFieldId: binding.fieldId };
    })
  );
  return mapped.some((condition) => condition == null)
    ? null
    : mapped.filter((condition) => condition != null);
}

export async function querySelectedJoin(
  session: CanvasRelationAnalysisSession,
  relationId: string,
  expectedRevision: number,
  signal?: AbortSignal
) {
  const target = session.locate(relationId, expectedRevision);
  if (target.relation.relType.case !== 'join')
    throw new SubstraitAnalysisError(
      'invalid_binding',
      'The selection is not a JoinRel.',
      relationId
    );
  const [output, ...inputs] = await Promise.all(
    [relationId, ...target.inputs].map((id) => session.query(id, signal))
  );
  session.locate(relationId, expectedRevision);
  signal?.throwIfAborted();
  const inputFields = joinInputFields(
    inputs,
    selectedJoinLabels(session, target, expectedRevision)
  );
  const fields = comparisonFields(inputFields);
  const inspected = inspectJoinConditionChain(
    target.plan,
    target.relation.relType.value.expression
  );
  return {
    relationId,
    revision: expectedRevision,
    target,
    output: output!,
    inputs,
    inputFields,
    fields,
    type: target.relation.relType.value.type,
    conditions: bindJoinConditions(inspected, fields),
  };
}

export type SelectedJoin = Awaited<ReturnType<typeof querySelectedJoin>>;
