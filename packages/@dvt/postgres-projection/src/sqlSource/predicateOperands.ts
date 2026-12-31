/** Resolve a PostgreSQL field or literal to one typed predicate operand. */
import type {
  Expression,
  Expression_Literal,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import { isoDateEpochDay } from '../postgresDateLiteral.js';
import { resolvePostgresFieldType } from '../postgresInputType.js';
import {
  buildPostgresScalarCast,
  postgresCastTypeName,
  resolvePostgresScalarCast,
} from '../postgresScalarCast.js';

import { builtinTypeName } from './castTypeName.js';
import {
  integerText,
  sourceBudget,
  sourceError,
  sqlObject,
  type SqlCompilationState,
  type SqlNameScope,
} from './context.js';
import { predicateLiteral } from './predicateExpressions.js';
import { resolveSourceOrdinal, sourceFieldExpression } from './references.js';
import { readLiteral } from './scalarLiteral.js';

export type PredicateContext = Readonly<{ state: SqlCompilationState; scope: SqlNameScope }>;

function bigintLiteral(node: PostgresAstNode): bigint | undefined {
  if (node['A_Const'] == null) return;
  const constant = sqlObject(node['A_Const']);
  if (constant['isnull'] === true) return;
  const text = integerText(constant);
  if (typeof text !== 'string' || !/^[+-]?\d{1,19}$/u.test(text)) return;
  const value = BigInt(text);
  if (BigInt.asIntN(64, value) === value) return value;
  return undefined;
}

export function isSqlNullConstant(node: PostgresAstNode): boolean {
  if (node['A_Const'] == null) return false;
  const constant = sqlObject(node['A_Const']);
  if (constant['isnull'] !== true) return false;
  const otherFact = Object.keys(constant).some((key) => key !== 'isnull' && key !== 'location');
  if (otherFact || Object.keys(node).length !== 1)
    return sourceError('unsupported_sql', 'A NULL literal cannot contain another value.', node);
  return true;
}

const bigintNames = new Set(['int8', 'bigint']);
const integerNames = new Set(['int4', 'integer', ...bigintNames]);
function exactNull(name: string, node: PostgresAstNode): Expression_Literal['literalType'] {
  const type = resolvePostgresFieldType(name, true);
  if (integerNames.has(name) || type.kind.case === 'decimal') return { case: 'null', value: type };
  return sourceError(
    'unsupported_sql',
    'A numeric NULL requires a built-in integer or fixed precision decimal type.',
    node
  );
}

function typedConstant(
  name: string,
  arg: PostgresAstNode
): Expression_Literal['literalType'] | undefined {
  if (isSqlNullConstant(arg)) return exactNull(name, arg);
  if (bigintNames.has(name)) {
    const value = bigintLiteral(arg);
    if (value !== undefined) return { case: 'i64', value };
  }
  if (name !== 'date' || arg['A_Const'] == null) return;
  const literal = readLiteral(arg);
  const day = literal.case === 'string' ? isoDateEpochDay(literal.value) : undefined;
  if (day === undefined)
    return sourceError(
      'unsupported_sql',
      'Expected a calendar date in ISO YYYY-MM-DD format (years 1000 to 9999).',
      arg
    );
  return { case: 'date', value: day };
}

type OperandReader = (ctx: PredicateContext, node: PostgresAstNode, depth: number) => Expression;

function castOperand(
  ctx: PredicateContext,
  node: PostgresAstNode,
  depth: number,
  read: OperandReader
): Expression {
  const cast = sqlObject(node['TypeCast']);
  const name = builtinTypeName(sqlObject(cast['typeName']));
  if (name == null)
    return sourceError('unsupported_sql', 'Expected a builtin scalar cast type.', node);
  const arg = sqlObject(cast['arg']);
  const constant = depth < 64 ? typedConstant(name, arg) : undefined;
  if (constant !== undefined) {
    sourceBudget(ctx.state);
    return predicateLiteral(constant);
  }
  const input = read(ctx, arg, depth + 1);
  const from = postgresCastTypeName(deriveExpressionSchema(input, ctx.scope.schema).type);
  return applyOperandCast(input, from, name, node);
}

function applyOperandCast(
  input: Expression,
  from: string | undefined,
  name: string,
  node: PostgresAstNode
): Expression {
  if (from === 'bigint' && bigintNames.has(name)) return input;
  const target = from == null ? null : resolvePostgresScalarCast(from, name);
  if (target == null)
    return sourceError(
      'unknown_type',
      'This explicit scalar cast is outside the Model profile.',
      node
    );
  return buildPostgresScalarCast(input, target.type);
}

export function operand(
  ctx: PredicateContext,
  node: PostgresAstNode,
  depth = 0,
  readCastArg: OperandReader = operand
): Expression {
  const { state, scope } = ctx;
  sourceBudget(state);
  if (depth > 64)
    return sourceError('unsupported_sql', 'Cast nesting exceeds the source profile.', node);
  const groupedOrdinal = scope.groupedOrdinals?.get(node);
  if (groupedOrdinal != null) return sourceFieldExpression(groupedOrdinal);
  if (Object.hasOwn(node, 'TypeCast')) return castOperand(ctx, node, depth, readCastArg);
  if (Object.hasOwn(node, 'ColumnRef'))
    return sourceFieldExpression(resolveSourceOrdinal(state, scope, node));
  if (Object.hasOwn(node, 'A_Const')) return predicateLiteral(readLiteral(node));
  return sourceError(
    'unsupported_sql',
    'Predicate operands require direct fields, admitted literals or explicit scalar casts.',
    node,
    'predicate_operand'
  );
}
