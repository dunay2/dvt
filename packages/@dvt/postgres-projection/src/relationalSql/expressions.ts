/** Lower canonical expressions in one explicit PostgreSQL input scope. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import {
  deriveConditionalType,
  deriveExpressionSchema,
  evaluateSubstraitExpression,
  type AggregateOperandScope,
} from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { lowerPostgresScalarCast } from '../postgresScalarCast.js';
import { dvtSubstraitExpressionReader } from '../substraitExpressionReader.js';

import { lowerLiteral } from './literals.js';
import { scalarSql } from './scalars.js';
import { unsupported, type ExpressionScope } from './scope.js';
import { lowerWindow } from './windows.js';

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

function lowerConditional(
  conditional: Extract<Expression['rexType'], { case: 'ifThen' }>['value'],
  operands: readonly SqlValue[]
): SqlValue {
  const type = deriveConditionalType(operands.map((operand) => operand.type));
  const defaultValue = conditional.else?.rexType;
  const defaultIsNull =
    defaultValue?.case === 'literal' && defaultValue.value.literalType.case === 'null';
  return {
    ast: {
      CaseExpr: {
        args: conditional.ifs.map((_clause, index) => ({
          CaseWhen: { expr: operands[index * 2]!.ast, result: operands[index * 2 + 1]!.ast },
        })),
        defresult: defaultIsNull ? { A_Const: { isnull: true } } : operands.at(-1)!.ast,
      },
    },
    type,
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
          scope,
          rex.value,
          operands.map(({ ast }) => ast),
          operands.map(({ type }) => type)
        ),
        type: rex.value.outputType!,
      };
    case 'windowFunction':
      return lowerWindow(rex.value, scope, operands);
    case 'ifThen':
      return lowerConditional(rex.value, operands);
    default:
      return unsupported('Expression has no admitted PostgreSQL lowering.');
  }
}

export const aggregateOperandScope = { rejectWindow: unsupported } as const;

export function expressionSql(
  expression: Expression | undefined,
  scope: ExpressionScope,
  aggregate?: AggregateOperandScope
): SqlValue {
  if (expression == null) return unsupported('Required expression is missing.');
  return evaluateSubstraitExpression<SqlValue>(
    expression,
    (node, operands) => lower(node, scope, operands),
    aggregate
  );
}

export function predicateSql(
  expression: Expression | undefined,
  scope: ExpressionScope,
  aggregate?: AggregateOperandScope
): PostgresAstNode {
  const result = expressionSql(expression, scope, aggregate);
  if (result.type.kind.case !== 'bool') return unsupported('Predicate must return a boolean.');
  return result.ast;
}
