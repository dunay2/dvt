/** Lower canonical expressions in one explicit PostgreSQL input scope. */
import type {
  Expression,
  Expression_WindowFunction,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { deriveExpressionSchema, evaluateSubstraitExpression } from '@dvt/substrait-analysis';

import { pgString, type PostgresAstNode } from '../postgresAst.js';
import { lowerPostgresScalarCast } from '../postgresScalarCast.js';
import { inspectFunctionProfile } from '../substrait-profile/functions.js';
import { rankingWindowProfiles, rowNumberProfile } from '../substrait-profile/rowNumber.js';
import { dvtSubstraitExpressionReader } from '../substraitExpressionReader.js';

import { lowerLiteral } from './literals.js';
import { sortAst, sortDirection } from './ordering.js';
import { scalarSql } from './scalars.js';
import { unsupported, type ExpressionScope } from './scope.js';

type SqlValue = Readonly<{ ast: PostgresAstNode; type: Type }>;
function lowerColumn(expression: Expression, scope: ExpressionScope): SqlValue {
  const ordinal = dvtSubstraitExpressionReader.fieldOrdinal(expression);
  if (ordinal == null) return unsupported('Expected a direct field reference.');
  const ast = scope.columns[ordinal];
  const field = scope.fields[ordinal];
  if (ast == null || field == null)
    return unsupported('Field reference is outside its input scope.');
  return { ast, type: field.type };
}

function lowerWindow(
  fn: Expression_WindowFunction,
  scope: ExpressionScope,
  inputs: readonly SqlValue[]
): SqlValue {
  const profile = inspectFunctionProfile(scope.plan, fn);
  if (!profile.ok) return unsupported('Window invocation is outside the admitted profile.');
  if (profile.value !== rowNumberProfile && !rankingWindowProfiles.includes(profile.value))
    return unsupported('Window invocation is outside the admitted profile.');
  const partitions = inputs.slice(0, fn.partitions.length).map(({ ast }) => ast);
  const sorts = fn.sorts.map((sort, index) =>
    sortAst(inputs[fn.partitions.length + index]!.ast, sortDirection(sort))
  );
  return {
    type: fn.outputType!,
    ast: {
      FuncCall: {
        funcname: [pgString(profile.value.identity.name)],
        over: {
          ...(partitions.length === 0 ? {} : { partitionClause: partitions }),
          ...(sorts.length === 0 ? {} : { orderClause: sorts }),
        },
      },
    },
  };
}

function lower(
  expression: Expression,
  scope: ExpressionScope,
  operands: readonly SqlValue[]
): SqlValue {
  const rex = expression.rexType;
  switch (rex.case) {
    case 'cast':
      return (
        lowerPostgresScalarCast(rex.value, operands[0]!) ??
        unsupported('Cast is outside the admitted PostgreSQL profile.')
      );
    case 'selection':
      return lowerColumn(expression, scope);
    case 'literal':
      return {
        ast: lowerLiteral(expression),
        type: deriveExpressionSchema(expression, scope.fields).type,
      };
    case 'scalarFunction':
      return {
        ast: scalarSql(
          scope.plan,
          rex.value,
          operands.map(({ ast }) => ast),
          operands.map(({ type }) => type)
        ),
        type: rex.value.outputType!,
      };
    case 'windowFunction':
      return lowerWindow(rex.value, scope, operands);
    default:
      return unsupported('Expression has no admitted PostgreSQL lowering.');
  }
}

export function expressionSql(
  expression: Expression | undefined,
  scope: ExpressionScope
): SqlValue {
  if (expression == null) return unsupported('Required expression is missing.');
  return evaluateSubstraitExpression<SqlValue>(expression, (node, operands) =>
    lower(node, scope, operands)
  );
}

export function predicateSql(
  expression: Expression | undefined,
  scope: ExpressionScope
): PostgresAstNode {
  const result = expressionSql(expression, scope);
  if (result.type.kind.case !== 'bool') return unsupported('Predicate must return a boolean.');
  return result.ast;
}
