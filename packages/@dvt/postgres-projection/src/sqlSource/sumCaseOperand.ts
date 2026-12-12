/** Bind a searched CASE in a PostgreSQL sum, retaining the ELSE value and exact scale. */
import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { isDecimalSumOperand, postgresDecimalType } from '../postgresDecimal.js';
import { sourceFieldType } from '../postgresInputType.js';
import { buildPostgresScalarCast } from '../postgresScalarCast.js';
import { comparable } from '../relationalSql/scalarArguments.js';

import { sourceBudget, sourceError, sqlList, sqlObject } from './context.js';
import { predicateLiteral } from './predicateExpressions.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { sourcePredicate } from './predicates.js';

const widenedBigint = postgresDecimalType(19, 0, true);

function bindBranch(context: PredicateContext, node: PostgresAstNode): Expression {
  const expression = operand(context, node);
  const { type } = deriveExpressionSchema(expression, context.scope.schema);
  if (isDecimalSumOperand(type)) return expression;
  if (type.kind.case === 'i64') return buildPostgresScalarCast(expression, widenedBigint);
  if (type.kind.case === 'i32') return expression;
  return sourceError('unknown_type', 'SUM CASE requires exact numeric branches.', node);
}

function containsSqlNull(value: unknown): boolean {
  if (value == null) return true;
  const constant = sqlObject(value)['A_Const'];
  return constant != null && sqlObject(constant)['isnull'] === true;
}

function widenBranch(
  value: Expression,
  type: Type,
  decimal: Type,
  node: PostgresAstNode
): Expression {
  if (type.kind.case !== 'i32') return value;
  if (!comparable([decimal, widenedBigint]))
    return sourceError('unknown_type', 'SUM CASE requires matching exact numeric types.', node);
  return buildPostgresScalarCast(
    buildPostgresScalarCast(value, sourceFieldType('i64', true)),
    decimal
  );
}

export function bindSumCase(context: PredicateContext, node: PostgresAstNode): Expression {
  const cases = sqlList(node['args']);
  if (node['arg'] != null || cases.length === 0)
    return sourceError('unsupported_sql', 'SUM requires a searched CASE with a WHEN clause.', node);
  const conditions = cases.map((entry) => sqlObject(sqlObject(entry)['CaseWhen']));
  const values = conditions.map((clause) => bindBranch(context, sqlObject(clause['result'])));
  const fallback = containsSqlNull(node['defresult'])
    ? undefined
    : bindBranch(context, sqlObject(node['defresult']));
  return conditional(context, node, { conditions, values, fallback });
}

function conditional(
  context: PredicateContext,
  node: PostgresAstNode,
  {
    conditions,
    values,
    fallback,
  }: Readonly<{
    conditions: readonly PostgresAstNode[];
    values: readonly Expression[];
    fallback: Expression | undefined;
  }>
): Expression {
  const typeOf = (value: Expression): Type =>
    deriveExpressionSchema(value, context.scope.schema).type;
  const types = [...values, ...(fallback == null ? [] : [fallback])].map(typeOf);
  const decimal = types.find(isDecimalSumOperand);
  if (decimal?.kind.case !== 'decimal')
    return sourceError('unknown_type', 'SUM CASE requires a bigint or decimal branch.', node);
  const widen = (value: Expression): Expression => widenBranch(value, typeOf(value), decimal, node);
  const branches = values.map(widen);
  const { precision, scale } = decimal.kind.value;
  const otherwise =
    fallback == null
      ? predicateLiteral({ case: 'null', value: postgresDecimalType(precision, scale, true) })
      : widen(fallback);
  if (!comparable([...branches, otherwise].map(typeOf)))
    return sourceError('unknown_type', 'SUM CASE requires matching exact numeric types.', node);
  return create(ExpressionSchema, {
    rexType: {
      case: 'ifThen',
      value: {
        ifs: conditions.map((clause, index) => {
          sourceBudget(context.state);
          return {
            if: sourcePredicate(context.state, context.scope, sqlObject(clause['expr'])),
            then: branches[index]!,
          };
        }),
        else: otherwise,
      },
    },
  });
}
