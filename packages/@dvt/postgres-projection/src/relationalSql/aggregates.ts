/** Lower admitted AggregateFunction messages without widening PostgreSQL result types. */
import {
  AggregateFunction_AggregationInvocation,
  type AggregateFunction,
  type AggregateRel_Measure,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import { pgCountRows, pgFunction, pgString, type PostgresAstNode } from '../postgresAst.js';
import { isDecimalSumOperand } from '../postgresDecimal.js';
import { countProfile, countValuesProfile } from '../substrait-profile/count.js';
import { decimalSumProfile } from '../substrait-profile/decimalSum.js';
import { inspectFunctionProfile } from '../substrait-profile/functions.js';
import type { FunctionProfile } from '../substrait-profile/invocation.js';
import { sumProfiles } from '../substrait-profile/sum.js';

import { expressionSql, predicateSql } from './expressions.js';
import { unsupported, type ExpressionScope } from './scope.js';

export function aggregateSql(
  measure: AggregateRel_Measure,
  scope: ExpressionScope
): PostgresAstNode {
  const fn = measure.measure ?? unsupported('An aggregate measure is required.');
  const profile = inspectFunctionProfile(scope.plan, fn);
  if (!profile.ok) return unsupported('Aggregate function is outside the admitted profile.');
  const filter = measure.filter == null ? undefined : predicateSql(measure.filter, scope);
  if (profile.value === countProfile) return withAggregateModifiers(pgCountRows(), filter);
  return lowerValueAggregate(fn, profile.value, scope, filter);
}

function withAggregateModifiers(
  call: PostgresAstNode,
  filter: PostgresAstNode | undefined,
  distinct = false
): PostgresAstNode {
  const modifiers = {
    ...(filter == null ? {} : { agg_filter: filter }),
    ...(distinct ? { agg_distinct: true } : {}),
  };
  return { FuncCall: { ...(call['FuncCall'] as PostgresAstNode), ...modifiers } };
}

function lowerValueAggregate(
  fn: AggregateFunction,
  profile: FunctionProfile,
  scope: ExpressionScope,
  filter: PostgresAstNode | undefined
): PostgresAstNode {
  const argument = fn.arguments[0]?.argType;
  if (argument?.case !== 'value') return unsupported('Aggregate has no target operand.');
  const value = expressionSql(argument.value, scope);
  if (profile === countValuesProfile) {
    const distinct = fn.invocation === AggregateFunction_AggregationInvocation.DISTINCT;
    return withAggregateModifiers(pgFunction('count', value.ast), filter, distinct);
  }
  return lowerSum(value, fn.outputType, profile, filter);
}

function lowerSum(
  value: ReturnType<typeof expressionSql>,
  result: AggregateFunction['outputType'],
  profile: FunctionProfile,
  filter: PostgresAstNode | undefined
): PostgresAstNode {
  const sum = withAggregateModifiers(pgFunction('sum', value.ast), filter);
  if (profile === decimalSumProfile) {
    if (!isDecimalSumOperand(value.type))
      return unsupported('Decimal SUM operand is outside the admitted range.');
    return sum;
  }
  if (!sumProfiles.includes(profile)) return unsupported('Aggregate has no target binding.');
  assertNumericSumTypes(value.type, result);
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
