/** Bind PostgreSQL WHERE and JOIN predicates to prepared columns and admitted scalar operations. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { comparable, isNullTestable } from '../relationalSql/scalarArguments.js';

import {
  sourceBudget,
  sourceError,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlNameScope,
} from './context.js';
import { predicateCall, predicateLiteral } from './predicateExpressions.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { sqlIdentifier } from './references.js';

const comparisons: Readonly<Record<string, readonly [string, string]>> = {
  '=': ['equal', 'not_equal'],
  '<>': ['not_equal', 'equal'],
  '!=': ['not_equal', 'equal'],
  '>': ['gt', 'lte'],
  '>=': ['gte', 'lt'],
  '<': ['lt', 'gte'],
  '<=': ['lte', 'gt'],
};

const nullTestKinds: ReadonlySet<unknown> = new Set(['IS_NULL', 'IS_NOT_NULL']);
const booleanGroupKinds: ReadonlySet<unknown> = new Set(['AND_EXPR', 'OR_EXPR']);

function comparison(ctx: PredicateContext, value: PostgresAstNode, negated: boolean): Expression {
  const names = sqlList(value['name']);
  const operator = names.length === 1 ? comparisons[sqlIdentifier(names[0])] : undefined;
  if (value['kind'] !== 'AEXPR_OP' || operator == null)
    return sourceError(
      'unsupported_sql',
      'Only admitted comparison operators are supported.',
      value
    );
  const args = [operand(ctx, sqlObject(value['lexpr'])), operand(ctx, sqlObject(value['rexpr']))];
  if (!comparable(args.map((arg) => deriveExpressionSchema(arg, ctx.scope.schema).type)))
    return sourceError(
      'unknown_type',
      'Comparison operands require the same admitted native type.',
      value
    );
  return predicateCall(ctx.state.plan, operator[negated ? 1 : 0], args);
}

function nullTest(ctx: PredicateContext, value: PostgresAstNode, negated: boolean): Expression {
  const kind = value['nulltesttype'];
  if (value['argisrow'] === true || !nullTestKinds.has(kind))
    return sourceError('unsupported_sql', 'Only scalar NULL predicates are admitted.', value);
  const arg = operand(ctx, sqlObject(value['arg']));
  if (!isNullTestable(deriveExpressionSchema(arg, ctx.scope.schema).type))
    return sourceError('unknown_type', 'NULL predicate type is not admitted.', value);
  return predicateCall(
    ctx.state.plan,
    (kind === 'IS_NULL') !== negated ? 'is_null' : 'is_not_null',
    [arg]
  );
}

function booleanGroup(
  ctx: PredicateContext,
  value: PostgresAstNode,
  negated: boolean,
  depth: number
): Expression {
  const op = value['boolop'];
  const args = sqlList(value['args']);
  if (op === 'NOT_EXPR' && args.length === 1)
    return bindPredicate(ctx, sqlObject(args[0]), !negated, depth + 1);
  if (!booleanGroupKinds.has(op) || args.length < 2)
    return sourceError('unsupported_sql', 'Unsupported Boolean predicate.', value);
  const name = (op === 'AND_EXPR') !== negated ? 'and' : 'or';
  const [first, ...rest] = args;
  const bind = (arg: unknown): Expression => bindPredicate(ctx, sqlObject(arg), negated, depth + 1);
  return rest.reduce<Expression>(
    (left, arg) => predicateCall(ctx.state.plan, name, [left, bind(arg)]),
    bind(first)
  );
}

function bindPredicate(
  ctx: PredicateContext,
  node: PostgresAstNode,
  negated: boolean,
  depth: number
): Expression {
  sourceBudget(ctx.state);
  if (depth > 64)
    return sourceError('unsupported_sql', 'Predicate nesting exceeds the source profile.', node);
  if (node['BoolExpr'] != null)
    return booleanGroup(ctx, sqlObject(node['BoolExpr']), negated, depth);
  if (node['A_Expr'] != null) return comparison(ctx, sqlObject(node['A_Expr']), negated);
  if (node['NullTest'] != null) return nullTest(ctx, sqlObject(node['NullTest']), negated);
  const value = operand(ctx, node);
  if (deriveExpressionSchema(value, ctx.scope.schema).type.kind.case !== 'bool')
    return sourceError('unknown_type', 'WHERE and ON require a Boolean expression.', node);
  return negated
    ? predicateCall(ctx.state.plan, 'equal', [
        value,
        predicateLiteral({ case: 'boolean', value: false }),
      ])
    : value;
}

export function sourcePredicate(
  state: SqlCompilationState,
  scope: SqlNameScope,
  node: PostgresAstNode
): Expression {
  return bindPredicate({ state, scope }, node, false, 0);
}
