/** Translate PostgreSQL's bigint SUM without reusing the checked i64 return type. */
import {
  AggregateFunctionSchema,
  AggregateFunction_AggregationInvocation,
  AggregationPhase,
  type AggregateFunction,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { isDecimalSumOperand, postgresDecimalType } from '../postgresDecimal.js';
import { buildPostgresScalarCast } from '../postgresScalarCast.js';
import { decimalSumInvocation, decimalSumProfile } from '../substrait-profile/decimalSum.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { assertOrdinarySqlCall, ensureSourceFunction } from './functionBindings.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { bindSumCase } from './sumCaseOperand.js';

function sumArgument(
  context: PredicateContext,
  call: PostgresAstNode,
  isAdmittedOperand: (type: Type) => boolean
): Expression {
  assertOrdinarySqlCall(call);
  const args = sqlList(call['args']);
  if (args.length !== 1) return sourceError('unsupported_sql', 'SUM requires one argument.', call);
  const arg = sqlObject(args[0]);
  const input =
    arg['CaseExpr'] == null
      ? operand(context, arg)
      : bindSumCase(context, sqlObject(arg['CaseExpr']));
  const { type } = deriveExpressionSchema(input, context.scope.schema);
  if (type.kind.case === 'i64')
    return buildPostgresScalarCast(input, postgresDecimalType(19, 0, true));
  if (isAdmittedOperand(type)) return input;
  return sourceError(
    'unknown_type',
    'SUM requires bigint or an admitted scale-zero decimal operand.',
    call
  );
}

export function sourceDecimalSum(
  context: PredicateContext,
  call: PostgresAstNode,
  isAdmittedOperand = isDecimalSumOperand
): AggregateFunction {
  const identity = decimalSumProfile.identity;
  const invocation = decimalSumInvocation();
  if (invocation == null)
    return sourceError('unsupported_sql', 'Decimal SUM is not admitted.', call);
  return create(AggregateFunctionSchema, {
    functionReference: ensureSourceFunction(context.state.plan, identity),
    outputType: postgresDecimalType(38, 0, true),
    arguments: [
      { argType: { case: 'value', value: sumArgument(context, call, isAdmittedOperand) } },
    ],
    options: invocation.options.map(({ name, preference }) => ({
      name,
      preference: [...preference],
    })),
    phase: AggregationPhase.INITIAL_TO_RESULT,
    invocation: AggregateFunction_AggregationInvocation.ALL,
  });
}
