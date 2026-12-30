import { JoinRel_JoinType } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';

import { readNegatedExists } from './antiSource.js';
import {
  sourceNameScope,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { filterSourceRows } from './filterRelation.js';
import { sourcePredicate } from './predicates.js';
import { combineSqlSources } from './relations.js';

function conjuncts(node: PostgresAstNode): readonly PostgresAstNode[] {
  if (node['BoolExpr'] == null) return [node];
  const group = sqlObject(node['BoolExpr']);
  if (group['boolop'] !== 'AND_EXPR') return [node];
  return sqlList(group['args']).map(sqlObject);
}

function filterCondition(
  state: SqlCompilationState,
  scope: SqlScope,
  node: PostgresAstNode
): SqlScope {
  const expression = sourcePredicate(state, sourceNameScope(state, scope), node);
  return filterSourceRows(state, scope, expression);
}

export function applySourceWhere(
  state: SqlCompilationState,
  scope: SqlScope,
  clause: PostgresAstNode,
  from: (syntax: unknown) => SqlScope
): SqlScope {
  const conditions = conjuncts(clause).map((node) => ({ node, anti: readNegatedExists(node) }));
  if (conditions.every(({ anti }) => anti == null)) return filterCondition(state, scope, clause);
  return conditions.reduce((current, { node, anti }) => {
    if (anti == null) return filterCondition(state, current, node);
    return combineSqlSources(state, current, from(anti.from), {
      type: JoinRel_JoinType.LEFT_ANTI,
      predicate: anti.predicate,
    });
  }, scope);
}
