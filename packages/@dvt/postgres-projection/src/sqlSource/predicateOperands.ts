/** Resolve a PostgreSQL field or literal to one typed predicate operand. */
import type {
  Expression,
  Expression_Literal,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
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

export type PredicateContext = Readonly<{ state: SqlCompilationState; scope: SqlNameScope }>;

function literalValue(node: PostgresAstNode): Expression_Literal['literalType'] | undefined {
  // A present protobuf scalar without its property represents the PostgreSQL default.
  const text = node['sval'];
  const flag = node['boolval'];
  const value = text == null ? undefined : (sqlObject(text)['sval'] ?? '');
  if (typeof value === 'string') return { case: 'string', value };
  const boolean = flag == null ? undefined : (sqlObject(flag)['boolval'] ?? false);
  if (typeof boolean === 'boolean') return { case: 'boolean', value: boolean };
}

function builtinTypeName(type: PostgresAstNode): string | undefined {
  if (sqlList(type['typmods']).length > 0 || sqlList(type['arrayBounds']).length > 0) return;
  if (type['setof'] === true || type['pct_type'] === true) return;
  const names = sqlList(type['names']).map(sqlIdentifier);
  if (names.length === 1) return names[0];
  if (names.length === 2 && names[0] === 'pg_catalog') return names[1];
}

function bigintLiteral(node: PostgresAstNode): bigint | undefined {
  if (node['A_Const'] == null) return;
  const constant = sqlObject(node['A_Const']);
  if (constant['isnull'] === true) return;
  const text = integerText(constant);
  if (typeof text !== 'string' || !/^[+-]?\d{1,19}$/u.test(text)) return;
  const value = BigInt(text);
  if (BigInt.asIntN(64, value) === value) return value;
}

function castOperand(ctx: PredicateContext, node: PostgresAstNode, depth: number): Expression {
  const cast = sqlObject(node['TypeCast']);
  const name = builtinTypeName(sqlObject(cast['typeName']));
  if (name == null)
    return sourceError('unsupported_sql', 'Expected a builtin scalar cast type.', node);
  const arg = sqlObject(cast['arg']);
  const explicitBigint = name === 'bigint' || name === 'int8';
  const bigint = explicitBigint && depth < 64 ? bigintLiteral(arg) : undefined;
  if (bigint !== undefined) {
    sourceBudget(ctx.state);
    return predicateLiteral({ case: 'i64', value: bigint });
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
  if (Object.hasOwn(node, 'TypeCast')) return castOperand(ctx, node, depth);
  if (Object.hasOwn(node, 'ColumnRef'))
    return sourceFieldExpression(resolveSourceOrdinal(state, scope, node));
  if (Object.hasOwn(node, 'A_Const')) {
    const value = literalValue(sqlObject(node['A_Const']));
    if (value !== undefined) return predicateLiteral(value);
  }
  return sourceError(
    'unsupported_sql',
    'Predicate operands require direct fields, admitted literals or explicit scalar casts.',
    node
  );
}
