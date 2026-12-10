/** Lower admitted AggregateFunction messages without widening PostgreSQL result types. */
import type {
  AggregateFunction,
  AggregateRel_Measure,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import { pgCountRows, pgFunction, pgString, type PostgresAstNode } from '../postgresAst.js';
import { isDecimalSumOperand } from '../postgresDecimal.js';
import { countProfile } from '../substrait-profile/count.js';
import { decimalSumProfile } from '../substrait-profile/decimalSum.js';
import { inspectFunctionProfile } from '../substrait-profile/functions.js';
import type { FunctionProfile } from '../substrait-profile/invocation.js';
import { sumProfiles } from '../substrait-profile/sum.js';

import { expressionSql } from './expressions.js';
import { unsupported, type ExpressionScope } from './scope.js';

export function aggregateSql(
  measure: AggregateRel_Measure,
  scope: ExpressionScope
): PostgresAstNode {
  if (measure.filter != null)
    return unsupported('Filtered aggregates are outside the admitted profile.');
  const fn = measure.measure ?? unsupported('An aggregate measure is required.');
  const profile = inspectFunctionProfile(scope.plan, fn);
  if (!profile.ok) return unsupported('Aggregate function is outside the admitted profile.');
  if (profile.value === countProfile) return pgCountRows();
  return lowerSum(fn, profile.value, scope);
}

function lowerSum(
  fn: AggregateFunction,
  profile: FunctionProfile,
  scope: ExpressionScope
): PostgresAstNode {
  const argument = fn.arguments[0]?.argType;
  if (argument?.case !== 'value') return unsupported('Aggregate has no target operand.');
  const value = expressionSql(argument.value, scope);
  if (profile === decimalSumProfile) {
    if (!isDecimalSumOperand(value.type))
      return unsupported('Decimal SUM operand is outside the admitted range.');
    return pgFunction('sum', value.ast);
  }
  if (!sumProfiles.includes(profile)) return unsupported('Aggregate has no target binding.');
  return numericSumSql(value, fn.outputType);
}

function numericSumSql(
  value: Readonly<{ ast: PostgresAstNode; type: Type }>,
  result: Type | undefined
): PostgresAstNode {
  assertNumericSumTypes(value.type, result);
  const sum = pgFunction('sum', value.ast);
  // PostgreSQL SUM(bigint) returns numeric; Substrait sum:i64 requires checked i64.
  return value.type.kind.case === 'i64'
    ? { TypeCast: { arg: sum, typeName: { names: [pgString('bigint')], typemod: -1 } } }
    : sum;
}

function assertNumericSumTypes(operand: Type, result: Type | undefined): void {
  const kind = operand.kind;
  if (kind.case !== 'i64' && kind.case !== 'fp64')
    return unsupported('SUM requires a numeric operand.');
  const checks = [kind.case === result?.kind.case, kind.value.typeVariationReference === 0];
  if (!checks.every(Boolean)) return unsupported('SUM operand and result types differ.');
}
