/** Resolve a PostgreSQL field or literal to one typed predicate operand. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  sourceBudget,
  sourceError,
  sqlObject,
  type SqlCompilationState,
  type SqlNameScope,
} from './context.js';
import { predicateLiteral } from './predicateExpressions.js';
import { resolveSourceOrdinal, sourceFieldExpression } from './references.js';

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

export function operand({ state, scope }: PredicateContext, node: PostgresAstNode): Expression {
  sourceBudget(state);
  if (Object.hasOwn(node, 'ColumnRef'))
    return sourceFieldExpression(resolveSourceOrdinal(state, scope, node));
  if (Object.hasOwn(node, 'A_Const')) {
    const value = literalValue(sqlObject(node['A_Const']));
    if (value !== undefined) return predicateLiteral(value);
  }
  return sourceError(
    'unsupported_sql',
    'Predicate operands require direct fields or admitted text/Boolean literals.',
    node
  );
}
