/** Resolve a PostgreSQL field or literal to one typed predicate operand. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { deriveExpressionSchema } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';
import {
  buildPostgresScalarCast,
  postgresCastTypeName,
  resolvePostgresScalarCast,
} from '../postgresScalarCast.js';

import {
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

function literalValue(node: PostgresAstNode): string | boolean | undefined {
  // A present protobuf scalar without its property represents the PostgreSQL default.
  const text = node['sval'];
  const flag = node['boolval'];
  const value = text == null ? undefined : (sqlObject(text)['sval'] ?? '');
  if (typeof value === 'string') return value;
  const boolean = flag == null ? undefined : (sqlObject(flag)['boolval'] ?? false);
  return typeof boolean === 'boolean' ? boolean : undefined;
}

function builtinTypeName(type: PostgresAstNode): string | undefined {
  if (sqlList(type['typmods']).length > 0 || sqlList(type['arrayBounds']).length > 0) return;
  if (type['setof'] === true || type['pct_type'] === true) return;
  const names = sqlList(type['names']).map(sqlIdentifier);
  if (names.length === 1) return names[0];
  if (names.length === 2 && names[0] === 'pg_catalog') return names[1];
}

function castOperand(ctx: PredicateContext, node: PostgresAstNode, depth: number): Expression {
  const cast = sqlObject(node['TypeCast']);
  const name = builtinTypeName(sqlObject(cast['typeName']));
  if (name == null)
    return sourceError('unsupported_sql', 'Expected a builtin scalar cast type.', node);
  const input = operand(ctx, sqlObject(cast['arg']), depth + 1);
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
