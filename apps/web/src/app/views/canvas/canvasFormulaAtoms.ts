/** Resolve literal and field tokens to canonical operand values. */
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import {
  TransformDependencyError,
  TRANSFORM_DEPENDENCY_REJECTION,
} from './TransformDependencyError';
import type { FormulaContext, FormulaValue } from './canvasFormulaValues';

export function formulaNumber(text: string): FormulaValue {
  if (/[.eE]/.test(text))
    return {
      expression: dvtSubstraitExpression.literal({ dataType: 'fp64', value: Number(text) }),
      dataType: 'double precision',
      fieldIds: [],
    };
  const value = BigInt(text);
  if (value < -(2n ** 63n) || value >= 2n ** 63n)
    throw new Error('Integer literal is outside i64 range.');
  return {
    expression: dvtSubstraitExpression.literal({ dataType: 'i64', value }),
    dataType: 'bigint',
    fieldIds: [],
  };
}

export function formulaText(value: string): FormulaValue {
  return {
    expression: dvtSubstraitExpression.literal({ dataType: 'string', value }),
    dataType: 'string',
    fieldIds: [],
  };
}

export function formulaName(name: string, context: FormulaContext): FormulaValue {
  const fields = context.fields.filter((field) => field.name === name);
  if (fields.length !== 1)
    throw new TransformDependencyError(
      fields.length === 0
        ? TRANSFORM_DEPENDENCY_REJECTION.unavailable
        : TRANSFORM_DEPENDENCY_REJECTION.ambiguous,
      [name]
    );
  const field = fields[0]!;
  return { expression: field.expression, dataType: field.dataType, fieldIds: [field.fieldId] };
}

export function formulaBoolean(value: boolean): FormulaValue {
  return {
    expression: dvtSubstraitExpression.literal({ dataType: 'bool', value }),
    dataType: 'boolean',
    fieldIds: [],
  };
}
