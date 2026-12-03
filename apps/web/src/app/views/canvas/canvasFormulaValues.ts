/** Construct admitted formula values without owning the formula grammar. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  buildPostgresScalarCast,
  resolveDvtSubstraitColumnFunctions,
  resolvePostgresScalarCast,
} from '@dvt/postgres-projection';
import { buildDvtSubstraitScalarFunction } from './canvasDvtSubstraitScalarFunction';
import { derivedOutputDataType } from './canvasDerivedOutputExpression';
import { bindFormulaNulls, formulaNull } from './canvasFormulaNull';

export type FormulaField = Readonly<{
  fieldId: string;
  name: string;
  dataType: string;
  expression: Expression;
}>;
export type FormulaValue = Readonly<{
  expression: Expression;
  dataType: string;
  fieldIds: readonly string[];
  untypedNull?: boolean;
}>;
export type FormulaContext = Readonly<{
  provider: string;
  plan: Plan;
  fields: readonly FormulaField[];
  allowColumnCast?: boolean;
}>;

export function formulaCast(operand: FormulaValue, typeName: string, context: FormulaContext) {
  if (operand.untypedNull) return { value: formulaNull(typeName, false), mayRejectValue: false };
  if (!context.allowColumnCast || context.provider !== 'postgres')
    throw new Error('Unsupported explicit cast.');
  const cast = resolvePostgresScalarCast(operand.dataType, typeName);
  if (cast == null) throw new Error('Unsupported explicit cast.');
  return {
    value: {
      expression: buildPostgresScalarCast(operand.expression, cast.type),
      dataType: cast.sqlType,
      fieldIds: operand.fieldIds,
    },
    mayRejectValue: cast.mayRejectValue,
  };
}

function scalarValue(
  expression: Expression | null,
  operands: readonly FormulaValue[],
  name: string
): FormulaValue {
  if (expression?.rexType.case !== 'scalarFunction')
    throw new Error(`Unavailable expression: ${name}.`);
  const type = expression.rexType.value.outputType;
  const dataType = type == null ? null : derivedOutputDataType(type);
  if (dataType == null) throw new Error('Unsupported expression type.');
  return {
    expression,
    dataType,
    fieldIds: [...new Set(operands.flatMap((operand) => operand.fieldIds))],
  };
}

export function formulaCall(
  name: string,
  supplied: readonly FormulaValue[],
  context: FormulaContext
): FormulaValue {
  const operands = bindFormulaNulls(name, supplied, context.provider);
  // Binary CONCAT is associative under the admitted ACCEPT_NULLS option.
  if (name.toLowerCase() === 'concat' && operands.length > 2)
    return operands
      .slice(1)
      .reduce((left, right) => formulaCall(name, [left, right], context), operands[0]!);
  const dataTypes = operands.map((operand) => operand.dataType);
  const capability = resolveDvtSubstraitColumnFunctions({
    dataTypes,
    provider: context.provider,
    resolution: 'complete',
  }).find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (capability == null)
    throw new Error(`Unavailable function or incompatible arguments: ${name}.`);
  const expression = buildDvtSubstraitScalarFunction({
    plan: context.plan,
    provider: context.provider,
    capabilityId: capability.capabilityId,
    dataTypes,
    operands: operands.map((operand) => operand.expression),
  });
  return scalarValue(expression, operands, name);
}
