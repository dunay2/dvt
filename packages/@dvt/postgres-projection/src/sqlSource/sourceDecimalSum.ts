/** Bind PostgreSQL SUM after checking the SQL context and typed argument. */
import type {
  AggregateFunction,
  Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { resolvePostgresSum } from '../substraitSumFunction.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { bindExactCase, readExactCase } from './exactCase.js';
import { assertOrdinarySqlCall, ensureSourceFunction } from './functionBindings.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { bindArithmetic } from './sourceArithmetic.js';

function readSumValue(context: PredicateContext, arg: PostgresAstNode, depth = 0): Expression {
  if (arg['TypeCast'] != null) return operand(context, arg, depth, readSumValue);
  if (arg['CaseExpr'] != null)
    return bindExactCase(context, readExactCase(sqlObject(arg['CaseExpr'])));
  return bindArithmetic(context, arg, depth);
}

function sumArgument(context: PredicateContext, call: PostgresAstNode): Expression {
  assertOrdinarySqlCall(call);
  const args = sqlList(call['args']);
  if (args.length !== 1) return sourceError('unsupported_sql', 'SUM requires one argument.', call);
  return readSumValue(context, sqlObject(args[0]));
}

function bindSourceSum(
  context: PredicateContext,
  call: PostgresAstNode,
  scope: 'grouped' | 'decimal'
): AggregateFunction {
  const input = sumArgument(context, call);
  const { type } = deriveExpressionSchema(input, context.scope.schema);
  const kind = type.kind.case;
  const admitted = kind === 'decimal' || kind === 'i64' || (scope === 'grouped' && kind === 'i32');
  const binding = admitted ? resolvePostgresSum(type) : undefined;
  if (!binding)
    return sourceError('unknown_type', 'SUM requires bigint or an admitted decimal operand.', call);
  const anchor = ensureSourceFunction(context.state.plan, binding.identity);
  return binding.create(anchor, input);
}

export function sourceDecimalSum(
  context: PredicateContext,
  call: PostgresAstNode
): AggregateFunction {
  return bindSourceSum(context, call, 'decimal');
}

export function sourceGroupedSum(
  context: PredicateContext,
  call: PostgresAstNode
): AggregateFunction {
  return bindSourceSum(context, call, 'grouped');
}
