/**
 * Owned concern: select the next admitted PostgreSQL rewrite in fixed order.
 * @baseline ADR-0064: syntax rewrites preserve canonical Substrait meaning and identity.
 */
import type { PostgresAstNode } from '../postgresAst.js';

import type { SqlSelect } from './bindings.js';
import { pushDownPredicate } from './predicatePushdown.js';
import { fuseProjection, pruneProjection, unwrapProjection } from './projectionRules.js';
import { invariant, replaceSqlNode } from './rewriteSyntax.js';
import type { SqlPath } from './syntax.js';

export type SqlRule =
  | 'SQLREAD1.PROJECTION_FUSION'
  | 'SQLREAD1.PREDICATE_PUSHDOWN'
  | 'SQLREAD1.COLUMN_PRUNING'
  | 'SQLREAD1.TRANSPARENT_SUBQUERY';
export type SqlRewrite = Readonly<{ ast: PostgresAstNode; rule: SqlRule; path: SqlPath }>;

function nextRule(select: SqlSelect, preservePredicates: boolean): SqlRewrite | undefined {
  return (
    fuseProjection(select, preservePredicates) ??
    (preservePredicates ? undefined : pushDownPredicate(select)) ??
    pruneProjection(select) ??
    unwrapProjection(select, preservePredicates)
  );
}

/** Postorder comes from the single admission pass; rule priority is fixed here. */
export function rewriteAdmittedSql(
  selects: readonly SqlSelect[],
  preservePredicates = false
): SqlRewrite | undefined {
  for (const select of selects) {
    const rewrite = nextRule(select, preservePredicates);
    if (rewrite !== undefined)
      return {
        ...rewrite,
        ast: replaceSqlNode(
          selects[selects.length - 1]?.ast ?? invariant('root SELECT is absent'),
          select.path,
          rewrite.ast
        ),
      };
  }
  return undefined;
}
