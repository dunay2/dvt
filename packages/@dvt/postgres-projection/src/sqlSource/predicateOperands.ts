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

import {
  integerText,
  sourceBudget,
  sourceError,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlNameScope,
} from './context.js';
import { predicateLiteral } from './predicateExpressions.js';
import { resolveSourceOrdinal, sourceFieldExpression, sqlIdentifier } from './references.js';
import { readLiteral } from './scalarLiteral.js';

export type PredicateContext = Readonly<{ state: SqlCompilationState; scope: SqlNameScope }>;

function builtinTypeName(type: PostgresAstNode): string | undefined {
  if (sqlList(type['arrayBounds']).length > 0) return;
  if (type['setof'] === true || type['pct_type'] === true) return;
  const names = sqlList(type['names']).map(sqlIdentifier);
  const name = builtinIdentifier(names);
  if (!name) return;
  const modifiers = sqlList(type['typmods']);
  if (!modifiers.length) return name;
  return decimalTypeName(name, modifiers);
}

function builtinIdentifier(names: readonly string[]): string | undefined {
  if (names.length === 1) return names[0];
  if (names.length === 2 && names[0] === 'pg_catalog') return names[1];
  return undefined;
}

function decimalTypeName(name: string, modifiers: readonly unknown[]): string | undefined {
  if (name !== 'numeric' && name !== 'decimal') return;
  if (modifiers.length > 2) return;
  const values = modifiers.map((modifier) =>
    integerText(sqlObject(sqlObject(modifier)['A_Const']))
  );
  if (values.every((value) => typeof value === 'string' && /^\d+$/.test(value)))
    return `${name}(${values.join(',')})`;
  return undefined;
}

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

const integerNames = new Set(['int4', 'integer', 'int8', 'bigint']);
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
  if (name === 'bigint' || name === 'int8') {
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

function castOperand(ctx: PredicateContext, node: PostgresAstNode, depth: number): Expression {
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
  const input = operand(ctx, arg, depth + 1);
  const from = postgresCastTypeName(deriveExpressionSchema(input, ctx.scope.schema).type);
  const target = from == null ? null : resolvePostgresScalarCast(from, name);
  if (target == null)
    return sourceError(
      'unknown_type',
      'This explicit scalar cast is outside the Model profile.',
      node
    );
  return buildPostgresScalarCast(input, target.type);
}

export function operand(ctx: PredicateContext, node: PostgresAstNode, depth = 0): Expression {
  const { state, scope } = ctx;
  sourceBudget(state);
  if (depth > 64)
    return sourceError('unsupported_sql', 'Cast nesting exceeds the source profile.', node);
  const aggregateOrdinal = scope.aggregateOrdinals?.get(node);
  if (aggregateOrdinal != null) return sourceFieldExpression(aggregateOrdinal);
  if (Object.hasOwn(node, 'TypeCast')) return castOperand(ctx, node, depth);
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
