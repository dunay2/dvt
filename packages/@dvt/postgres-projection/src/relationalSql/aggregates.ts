/** Lower admitted AggregateFunction messages without widening PostgreSQL result types. */
import {
  AggregateFunction_AggregationInvocation,
  type AggregateFunction,
  type AggregateRel_Measure,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import { pgCountRows, pgFunction, pgString, type PostgresAstNode } from '../postgresAst.js';
import { decimalSumScale } from '../postgresDecimal.js';
import { checkedPostgresDecimal38 } from '../postgresOutputType.js';
import { countProfile, countValuesProfile } from '../substrait-profile/count.js';
import { decimalSumProfile } from '../substrait-profile/decimalSum.js';
import { inspectFunctionProfile } from '../substrait-profile/functions.js';
import type { FunctionProfile } from '../substrait-profile/invocation.js';
import { sumOverload, sumProfiles } from '../substrait-profile/sum.js';

import { aggregateOperandScope, expressionSql, predicateSql } from './expressions.js';
import { unsupported, type ExpressionScope } from './scope.js';

export function aggregateSql(
  measure: AggregateRel_Measure,
  scope: ExpressionScope
): PostgresAstNode {
  const fn = measure.measure ?? unsupported('An aggregate measure is required.');
  const profile = inspectFunctionProfile(scope.plan, fn);
  if (!profile.ok) return unsupported('Aggregate function is outside the admitted profile.');
  const filter =
    measure.filter == null ? undefined : predicateSql(measure.filter, scope, aggregateOperandScope);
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
  const value = expressionSql(argument.value, scope, aggregateOperandScope);
  if (profile === countValuesProfile) {
    const distinct = fn.invocation === AggregateFunction_AggregationInvocation.DISTINCT;
    return withAggregateModifiers(pgFunction('count', value.ast), filter, distinct);
  }
  if (profile === decimalSumProfile) return lowerDecimalSum(value, fn, scope, filter);
  return lowerSum(value, profile, filter);
}

function lowerDecimalSum(
  value: ReturnType<typeof expressionSql>,
  fn: AggregateFunction,
  scope: ExpressionScope,
  filter: PostgresAstNode | undefined
): PostgresAstNode {
  const scale = decimalSumScale(value.type);
  if (scale === undefined || scale !== decimalSumScale(fn.outputType!))
    return unsupported('Decimal SUM requires the input scale on its result.');
  const sum = withAggregateModifiers(pgFunction('sum', value.ast), filter);
  if (scope.purpose === 'editable') return sum;
  return checkedPostgresDecimal38(sum, scale);
}

function lowerSum(
  value: ReturnType<typeof expressionSql>,
  profile: FunctionProfile,
  filter: PostgresAstNode | undefined
): PostgresAstNode {
  const sum = withAggregateModifiers(pgFunction('sum', value.ast), filter);

  if (!sumProfiles.includes(profile)) return unsupported('Aggregate has no target binding.');
  if (sumOverload(value.type)?.signature !== profile.identity.name)
    return unsupported('SUM operand and declared signature differ.');
  // PostgreSQL SUM(bigint) returns numeric; Substrait sum:i64 requires checked i64.
  return value.type.kind.case === 'i64'
    ? { TypeCast: { arg: sum, typeName: { names: [pgString('bigint')], typemod: -1 } } }
    : sum;
}
