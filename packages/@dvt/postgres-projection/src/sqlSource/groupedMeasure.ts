/** Bind PostgreSQL aggregate invocations and filters in the input scope. */
import {
  AggregateFunctionSchema,
  AggregateFunction_AggregationInvocation,
  AggregateRel_MeasureSchema,
  AggregationPhase,
  type AggregateFunction,
  type AggregateRel_Measure,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';
import { sourceFieldType } from '../postgresInputType.js';
import { countProfile, countValuesProfile } from '../substrait-profile/count.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import {
  assertOrdinarySqlCall,
  builtinSqlCallName,
  ensureSourceFunction,
} from './functionBindings.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { sourcePredicate } from './predicates.js';
import { sourceGroupedSum } from './sourceDecimalSum.js';

type GroupedMeasure = Readonly<{ name: 'count' | 'sum'; call: PostgresAstNode }>;

export function readGroupedMeasure(node: PostgresAstNode): GroupedMeasure | null {
  if (node['FuncCall'] == null) return null;
  const call = sqlObject(node['FuncCall']);
  if (call['over'] != null) return null;
  const name = builtinSqlCallName(call);
  return name === 'count' || name === 'sum' ? { name, call } : null;
}

function bindCount(context: PredicateContext, call: PostgresAstNode): AggregateFunction {
  const { agg_star: star, agg_distinct: distinct, ...invocation } = call;
  assertOrdinarySqlCall(invocation);
  const args = sqlList(invocation['args']);
  if (star === true && distinct === true)
    return sourceError('unsupported_sql', 'COUNT DISTINCT requires one value.', call);
  if (args.length !== (star === true ? 0 : 1))
    return sourceError('unsupported_sql', 'COUNT requires * or one value.', call);
  const { identity } = star === true ? countProfile : countValuesProfile;
  return create(AggregateFunctionSchema, {
    functionReference: ensureSourceFunction(context.state.plan, identity),
    outputType: sourceFieldType('i64', false),
    arguments: args.map((arg) => ({
      argType: { case: 'value' as const, value: operand(context, sqlObject(arg)) },
    })),
    phase: AggregationPhase.INITIAL_TO_RESULT,
    invocation:
      distinct === true
        ? AggregateFunction_AggregationInvocation.DISTINCT
        : AggregateFunction_AggregationInvocation.ALL,
  });
}

export function bindGroupedMeasure(
  context: PredicateContext,
  { name, call }: GroupedMeasure
): AggregateRel_Measure {
  const { agg_filter: filter, ...invocation } = call;
  return create(AggregateRel_MeasureSchema, {
    measure:
      name === 'count' ? bindCount(context, invocation) : sourceGroupedSum(context, invocation),
    ...(filter == null
      ? {}
      : { filter: sourcePredicate(context.state, context.scope, sqlObject(filter)) }),
  });
}
