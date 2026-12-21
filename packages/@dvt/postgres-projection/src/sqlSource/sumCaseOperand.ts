/** Bind a searched CASE in a PostgreSQL sum, retaining the ELSE value and exact scale. */
import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import {
  exactDecimal,
  isAdmittedPostgresDecimal,
  postgresDecimalType,
} from '../postgresDecimal.js';
import { sourceFieldType } from '../postgresInputType.js';
import {
  buildPostgresScalarCast,
  postgresIntegerDigits,
  postgresCastTypeName,
  resolvePostgresScalarCast,
} from '../postgresScalarCast.js';
import { comparable } from '../relationalSql/scalarArguments.js';

import { sourceBudget, sourceError, sqlList, sqlObject } from './context.js';
import { predicateLiteral } from './predicateExpressions.js';
import { isSqlNullConstant, operand, type PredicateContext } from './predicateOperands.js';
import { sourcePredicate } from './predicates.js';

type SumBranch = Readonly<{ value: Expression; type: Type; whole: number; scale: number }>;

function bindBranch(context: PredicateContext, node: PostgresAstNode): SumBranch | null {
  if (isSqlNullConstant(node)) return null;
  const value = operand(context, node);
  const { type } = deriveExpressionSchema(value, context.scope.schema);
  const digits = postgresIntegerDigits(type);
  if (digits != null) return { value, type, whole: digits, scale: 0 };
  const decimal = exactDecimal(type);
  if (!decimal)
    return sourceError('unknown_type', 'SUM CASE requires exact numeric branches.', node);
  return { value, type, whole: decimal.precision - decimal.scale, scale: decimal.scale };
}

function caseResultType(branches: readonly (SumBranch | null)[], node: PostgresAstNode): Type {
  const arms = branches.filter((arm) => arm != null);
  if (!arms.length)
    return sourceError(
      'unknown_type',
      'SUM CASE requires at least one typed numeric branch.',
      node
    );
  if (arms.every((arm) => arm.type.kind.case === 'i32')) return sourceFieldType('i32', true);
  const whole = arms.reduce((width, arm) => Math.max(width, arm.whole), 0);
  const scale = arms.reduce((width, arm) => Math.max(width, arm.scale), 0);
  if (!isAdmittedPostgresDecimal(whole + scale, scale))
    return sourceError(
      'unknown_type',
      'SUM CASE requires more than the supported decimal precision.',
      node
    );
  return postgresDecimalType(whole + scale, scale, true);
}

function alignBranch(branch: SumBranch | null, target: Type, node: PostgresAstNode): Expression {
  if (!branch) return predicateLiteral({ case: 'null', value: target });
  const { type, value } = branch;
  if (comparable([target, type])) return value;
  const from = postgresCastTypeName(type);
  const to = postgresCastTypeName(target);
  const cast = from && to ? resolvePostgresScalarCast(from, to) : null;
  if (!cast || cast.mayRejectValue)
    return sourceError('unknown_type', 'SUM CASE requires matching exact numeric types.', node);
  return buildPostgresScalarCast(value, cast.type);
}

export function bindSumCase(context: PredicateContext, node: PostgresAstNode): Expression {
  const cases = sqlList(node['args']);
  if (node['arg'] != null || cases.length === 0)
    return sourceError('unsupported_sql', 'SUM requires a searched CASE with a WHEN clause.', node);
  const conditions = cases.map((entry) => sqlObject(sqlObject(entry)['CaseWhen']));
  const values = conditions.map((clause) => bindBranch(context, sqlObject(clause['result'])));
  const fallback =
    node['defresult'] == null ? null : bindBranch(context, sqlObject(node['defresult']));
  const type = caseResultType([...values, fallback], node);
  const align = (branch: SumBranch | null): Expression => alignBranch(branch, type, node);
  return create(ExpressionSchema, {
    rexType: {
      case: 'ifThen',
      value: {
        ifs: conditions.map((clause, index) => {
          sourceBudget(context.state);
          return {
            if: sourcePredicate(context.state, context.scope, sqlObject(clause['expr'])),
            then: align(values[index]!),
          };
        }),
        else: align(fallback),
      },
    },
  });
}
