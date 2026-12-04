/**
 * Owned concern: adapt the selected JOIN input scope to the shared scalar formula compiler.
 * @baseline GH-3612: a scalar predicate may depend on both input rows.
 * @decision Compile to the existing canonical expression, never a JOIN-specific formula AST.
 * @consequence Input ordinals, provider admission and boolean result are enforced before mutation.
 * @version 1.0.0
 */
import { clone } from '@bufbuild/protobuf';
import { PlanSchema, type Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { JoinInputField, SelectedJoin } from './canvasSelectedJoin';
import type { RelationAnalysisResult } from '@dvt/substrait-analysis';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import {
  compileDerivedOutputFormula,
  describeDerivedOutputFormula,
} from './canvasDerivedOutputFormula';
import { derivedOutputDataType } from './canvasDerivedOutputExpression';
import { postgresCastTypeName } from '@dvt/postgres-projection';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { buildSelectedJoinExpression } from './canvasSelectedJoinExpression';
import type { DvtSubstraitJoinPredicateCondition } from './canvasDvtSubstraitJoinCondition';

export const JOIN_PREDICATE_FORMULA_REJECTION = {
  invalid: 'invalid',
  booleanRequired: 'booleanRequired',
} as const;

export class JoinPredicateFormulaError extends Error {
  constructor(
    readonly reason: keyof typeof JOIN_PREDICATE_FORMULA_REJECTION,
    cause?: unknown
  ) {
    super(reason, { cause });
    this.name = 'JoinPredicateFormulaError';
  }
}

export function joinPredicateOperandName(inputIndex: number, label: string): string {
  return `${inputIndex === 0 ? 'L' : 'R'}.${label}`;
}

export function joinPredicateSqlInputs(
  inputs: readonly Pick<RelationAnalysisResult, 'bindings' | 'fields'>[]
) {
  return inputs.map(({ bindings, fields }) => {
    const names = new Map(
      bindings
        .filter((field) => field.parentFieldId == null)
        .map((field) => [field.outputOrdinal, field.displayName ?? field.fieldId])
    );
    return fields.map((field, ordinal) => ({ field, name: names.get(ordinal) ?? String(ordinal) }));
  });
}

export function inspectJoinFormula(
  formula: string,
  compile: (formula: string) => ReturnType<typeof compileJoinFormulaInScope>,
  copy: CanvasSemanticEditorCopy['joinFormula']
) {
  if (formula.trim() === '') return { result: null, error: null };
  try {
    return { result: compile(formula), error: null };
  } catch (cause) {
    return {
      result: null,
      error: cause instanceof JoinPredicateFormulaError ? copy[cause.reason] : copy.invalid,
    };
  }
}

export function joinPredicateFormulaFields(fields: readonly JoinInputField[]) {
  return fields.flatMap((field) => {
    const dataType = derivedOutputDataType(field.type) ?? postgresCastTypeName(field.type);
    if (dataType == null || dataType === 'unknown') return [];
    return [
      {
        fieldId: field.fieldId,
        ordinal: field.ordinal,
        inputIndex: field.inputIndex,
        name: joinPredicateOperandName(field.inputIndex, field.label),
        dataType,
        expression: dvtSubstraitExpression.field(field.ordinal),
      },
    ];
  });
}

export function joinPredicateFormulaScope(selected: SelectedJoin) {
  const fields = joinPredicateFormulaFields(selected.inputFields);
  const names: string[] = [];
  fields.forEach((field) => {
    names[field.ordinal] = field.name;
  });
  const expression =
    selected.target.relation.relType.case === 'join'
      ? selected.target.relation.relType.value.expression
      : undefined;
  return {
    fields,
    formula:
      expression == null
        ? null
        : describeDerivedOutputFormula(selected.target.plan, expression, names),
    references: fields.map((field) => ({
      relationId: selected.inputs[field.inputIndex]!.relationId,
      fieldId: field.fieldId,
      name: field.name,
    })),
  };
}

export function compileJoinPredicateFormula(
  selected: SelectedJoin,
  formula: string,
  provider: string
) {
  return compileJoinFormulaInScope(
    selected.target.plan,
    joinPredicateFormulaFields(selected.inputFields),
    formula,
    provider
  );
}

export function compileJoinFormulaInScope(
  inputPlan: Plan,
  fields: ReturnType<typeof joinPredicateFormulaFields>,
  formula: string,
  provider: string
) {
  const plan = clone(PlanSchema, { ...inputPlan, relations: [] });
  let result: ReturnType<typeof compileDerivedOutputFormula>;
  try {
    result = compileDerivedOutputFormula({
      formula,
      fields,
      provider,
      plan,
      allowColumnCast: true,
    });
  } catch (cause) {
    throw new JoinPredicateFormulaError(JOIN_PREDICATE_FORMULA_REJECTION.invalid, cause);
  }
  if (result.dataType !== 'boolean')
    throw new JoinPredicateFormulaError(JOIN_PREDICATE_FORMULA_REJECTION.booleanRequired);
  return { plan, expression: result.expression, mayRejectValue: result.mayRejectValue };
}

export function describeJoinConditionFormula(
  selected: SelectedJoin,
  conditions: readonly DvtSubstraitJoinPredicateCondition[]
): string | null {
  const { plan, expression } = buildSelectedJoinExpression(
    { ...selected, plan: selected.target.plan },
    conditions
  );
  const names: string[] = [];
  joinPredicateFormulaFields(selected.inputFields).forEach((field) => {
    names[field.ordinal] = field.name;
  });
  return describeDerivedOutputFormula(plan, expression, names);
}
