/** Translate PostgreSQL's bigint SUM without reusing the checked i64 return type. */
import {
  AggregateFunctionSchema,
  AggregateFunction_AggregationInvocation,
  AggregationPhase,
  type AggregateFunction,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { isDecimalSumOperand, postgresDecimalType } from '../postgresDecimal.js';
import { buildPostgresScalarCast } from '../postgresScalarCast.js';
import { decimalSumInvocation, decimalSumProfile } from '../substrait-profile/decimalSum.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import {
  assertOrdinarySqlCall,
  builtinSqlCallName,
  ensureSourceFunction,
} from './functionBindings.js';
import { operand, type PredicateContext } from './predicateOperands.js';

export function sourceSumCall(node: PostgresAstNode): PostgresAstNode | null {
  if (node['FuncCall'] == null) return null;
  const call = sqlObject(node['FuncCall']);
  if (call['over'] != null) return null;
  return builtinSqlCallName(call) === 'sum' ? call : null;
}

function sumArgument(context: PredicateContext, call: PostgresAstNode): Expression {
  assertOrdinarySqlCall(call);
  const args = sqlList(call['args']);
  if (args.length !== 1) return sourceError('unsupported_sql', 'SUM requires one argument.', call);
  const input = operand(context, sqlObject(args[0]));
  const { type } = deriveExpressionSchema(input, context.scope.schema);
  if (type.kind.case === 'i64')
    return buildPostgresScalarCast(input, postgresDecimalType(19, 0, true));
  if (isDecimalSumOperand(type)) return input;
  return sourceError(
    'unknown_type',
    'SUM requires bigint or an admitted scale-zero decimal operand.',
    call
  );
}

export function sourceDecimalSum(
  context: PredicateContext,
  call: PostgresAstNode
): AggregateFunction {
  const identity = decimalSumProfile.identity;
  const invocation = decimalSumInvocation();
  if (invocation == null)
    return sourceError('unsupported_sql', 'Decimal SUM is not admitted.', call);
  return create(AggregateFunctionSchema, {
    functionReference: ensureSourceFunction(context.state.plan, identity),
    outputType: postgresDecimalType(38, 0, true),
    arguments: [{ argType: { case: 'value', value: sumArgument(context, call) } }],
    options: invocation.options.map(({ name, preference }) => ({
      name,
      preference: [...preference],
    })),
    phase: AggregationPhase.INITIAL_TO_RESULT,
    invocation: AggregateFunction_AggregationInvocation.ALL,
  });
}
