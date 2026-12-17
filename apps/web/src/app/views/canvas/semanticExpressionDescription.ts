/** Describe canonical expression values without introducing an expression model. */
import type {
  Expression,
  Expression_Literal,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { describeFormulaCast } from './canvasFormulaDescription';
import {
  operatorLabel,
  scalarLabel,
  windowLabel,
  type ExpressionLabel,
} from './semanticExpressionFunctionLabels';

export function literalLabel(expression: Expression): string {
  if (expression.rexType.case !== 'literal') return 'literal';
  const resolved = dvtSubstraitExpression.literalValue(expression);
  if (resolved?.dataType === 'precisionTimestampTz') return resolved.value;
  return literalValueLabel(expression.rexType.value.literalType);
}

function literalValueLabel(literal: Expression_Literal['literalType']): string {
  switch (literal.case) {
    case 'string':
      return `'${literal.value.replaceAll("'", "''")}'`;
    case 'null':
    case undefined:
      return 'NULL';
    default:
      return String(literal.value);
  }
}

function selectionLabel(expression: Expression, fields: readonly string[]): string {
  const ordinal = dvtSubstraitExpression.fieldOrdinal(expression);
  return ordinal == null ? 'field' : (fields[ordinal] ?? `field[${ordinal}]`);
}

export function createSemanticExpressionDescription(plan: Plan) {
  const names = new Map(
    plan.extensions.flatMap((entry) =>
      entry.mappingType.case === 'extensionFunction'
        ? [
            [
              entry.mappingType.value.functionAnchor,
              entry.mappingType.value.name.split(':', 1)[0]!,
            ] as const,
          ]
        : []
    )
  );
  const functionName = (reference: number): string => names.get(reference) ?? `fn#${reference}`;
  function describeExpression(
    expression: Expression,
    fields: readonly string[],
    nested = false
  ): string {
    const rex = expression.rexType;
    const render: ExpressionLabel = (operand) => describeExpression(operand, fields);
    switch (rex.case) {
      case 'selection':
        return selectionLabel(expression, fields);
      case 'literal':
        return literalLabel(expression);
      case 'cast':
        return describeFormulaCast(expression, render) ?? 'cast';
      case 'windowFunction':
        return windowLabel(rex.value, functionName(rex.value.functionReference), render);
      case 'scalarFunction':
        return scalarLabel(
          rex.value,
          functionName(rex.value.functionReference),
          (operand) => describeExpression(operand, fields, true),
          nested
        );
      default:
        return rex.case ?? 'expression';
    }
  }
  return { describeExpression, functionName, operatorLabel };
}
