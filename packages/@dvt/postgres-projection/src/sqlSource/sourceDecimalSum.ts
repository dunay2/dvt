/** Bind PostgreSQL SUM with the exact result for its input type. */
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
import { decimalSumScale, postgresDecimalType } from '../postgresDecimal.js';
import { buildPostgresScalarCast } from '../postgresScalarCast.js';
import { decimalSumInvocation, decimalSumProfile } from '../substrait-profile/decimalSum.js';
import { arithmeticSumUrn, sumOverload } from '../substrait-profile/sumCapabilities.js';
import { createSumFunction } from '../substraitSumFunction.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { assertOrdinarySqlCall, ensureSourceFunction } from './functionBindings.js';
import type { PredicateContext } from './predicateOperands.js';
import { bindArithmetic } from './sourceArithmetic.js';
import { bindSumCase } from './sumCaseOperand.js';

function sumArgument(context: PredicateContext, call: PostgresAstNode): Expression {
  assertOrdinarySqlCall(call);
  const args = sqlList(call['args']);
  if (args.length !== 1) return sourceError('unsupported_sql', 'SUM requires one argument.', call);
  const arg = sqlObject(args[0]);
  return arg['CaseExpr'] == null
    ? bindArithmetic(context, arg)
    : bindSumCase(context, sqlObject(arg['CaseExpr']));
}

function decimalOperand(
  input: Expression,
  type: Type,
  call: PostgresAstNode
): Readonly<{ value: Expression; scale: number }> {
  if (type.kind.case === 'i64')
    return { value: buildPostgresScalarCast(input, postgresDecimalType(19, 0, true)), scale: 0 };
  const scale = decimalSumScale(type);
  if (scale !== undefined) return { value: input, scale };
  return sourceError('unknown_type', 'SUM requires bigint or an admitted decimal operand.', call);
}

function decimalMeasure(
  context: PredicateContext,
  { value, scale }: ReturnType<typeof decimalOperand>,
  call: PostgresAstNode
): AggregateFunction {
  const identity = decimalSumProfile.identity;
  const invocation = decimalSumInvocation();
  if (invocation == null)
    return sourceError('unsupported_sql', 'Decimal SUM is not admitted.', call);
  return create(AggregateFunctionSchema, {
    functionReference: ensureSourceFunction(context.state.plan, identity),
    outputType: postgresDecimalType(38, scale, true),
    arguments: [{ argType: { case: 'value', value } }],
    options: invocation.options.map(({ name, preference }) => ({
      name,
      preference: [...preference],
    })),
    phase: AggregationPhase.INITIAL_TO_RESULT,
    invocation: AggregateFunction_AggregationInvocation.ALL,
  });
}

export function sourceDecimalSum(
  context: PredicateContext,
  call: PostgresAstNode
): AggregateFunction {
  const input = sumArgument(context, call);
  const { type } = deriveExpressionSchema(input, context.scope.schema);
  return decimalMeasure(context, decimalOperand(input, type, call), call);
}

export function sourceGroupedSum(
  context: PredicateContext,
  call: PostgresAstNode
): AggregateFunction {
  const input = sumArgument(context, call);
  const { type } = deriveExpressionSchema(input, context.scope.schema);
  if (type.kind.case !== 'i32')
    return decimalMeasure(context, decimalOperand(input, type, call), call);
  const overload = sumOverload(type);
  if (overload == null)
    return sourceError('unknown_type', 'Integer SUM has no admitted overload.', call);
  const reference = ensureSourceFunction(context.state.plan, {
    urn: arithmeticSumUrn,
    name: overload.signature,
  });
  return createSumFunction(reference, input, type);
}
