/** Reopen the supported canonical scalar expressions in the Canvas formula syntax. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { postgresCastTypeName } from '@dvt/postgres-projection';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import { describeScalar } from './canvasFormulaScalarDescription';

type Render = (expression: Expression) => string | null;
const nullTypes = new Map([
  ['i64', 'BIGINT'],
  ['fp64', 'DOUBLE PRECISION'],
  ['bool', 'BOOLEAN'],
]);

export function formulaFieldReference(name: string): string {
  return /^[A-Za-z_][A-Za-z_0-9]*$/.test(name) &&
    !/^(true|false|null|and|or|is|not|cast|extract|year|from|at|time|zone)$/i.test(name)
    ? name
    : `"${name.replaceAll('"', '""')}"`;
}

function describeLiteral(expression: Expression): string | null {
  const nullType = dvtSubstraitExpression.nullType(expression);
  if (nullType != null) {
    const type = nullTypes.get(nullType.kind.case ?? '');
    return type == null ? 'NULL' : `CAST(NULL AS ${type})`;
  }
  const literal = dvtSubstraitExpression.literalValue(expression);
  if (literal == null || literal.dataType === 'precisionTimestampTz') return null;
  if (literal.dataType === 'string') return `'${literal.value.replaceAll("'", "''")}'`;
  return literal.dataType === 'fp64' ? describeDecimal(literal.value) : String(literal.value);
}

function describeDecimal(value: number): string {
  if (Object.is(value, -0)) return '-0.0';
  const text = String(value);
  return /[.eE]/.test(text) ? text : `${text}.0`;
}

export function describeFormulaCast(expression: Expression, render: Render): string | null {
  const rex = expression.rexType;
  if (rex.case !== 'cast' || rex.value.input == null) return null;
  const type = postgresCastTypeName(rex.value.type);
  const operand = render(rex.value.input);
  return type == null || operand == null ? null : `CAST(${operand} AS ${type})`;
}

export function describeDerivedOutputFormula(
  plan: Plan,
  expression: Expression,
  inputNames: readonly string[]
): string | null {
  const render: Render = (operand) => describeDerivedOutputFormula(plan, operand, inputNames);
  switch (expression.rexType.case) {
    case 'selection': {
      const ordinal = dvtSubstraitExpression.fieldOrdinal(expression);
      const name = ordinal == null ? undefined : inputNames[ordinal];
      return name == null ? null : formulaFieldReference(name);
    }
    case 'literal':
      return describeLiteral(expression);
    case 'cast':
      return describeFormulaCast(expression, render);
    case 'scalarFunction':
      return describeScalar(plan, expression.rexType.value, render);
    default:
      return null;
  }
}
