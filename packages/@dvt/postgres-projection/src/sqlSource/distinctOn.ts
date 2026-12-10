import type { PostgresAstNode } from '../postgresAst.js';

import { projectComputedTargets } from './computedTargets.js';
import {
  sourceError,
  sourceNameScope,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlNameScope,
  type SqlScope,
} from './context.js';
import { filterSourceRows } from './filterRelation.js';
import { sortOrdinal, sourceSortField } from './ordering.js';
import { predicateCall, predicateLiteral } from './predicateExpressions.js';
import { sourceFieldExpression } from './references.js';
import type { SqlTargetSelection } from './selection.js';
import { sourceRowNumber } from './windowTargets.js';

type BoundOrder = Readonly<{
  keys: ReadonlySet<number>;
  sorts: readonly ReturnType<typeof sourceSortField>[];
}>;

function bindDistinctOrder(
  names: SqlNameScope,
  resolve: (node: PostgresAstNode) => number,
  select: PostgresAstNode,
  distinct: readonly unknown[]
): BoundOrder {
  const keys = new Set(distinct.map((item) => resolve(sqlObject(item))));
  const syntax = sqlList(select['sortClause']).map((item) => sqlObject(sqlObject(item)['SortBy']));
  const orderPrefix = new Set(
    syntax.slice(0, keys.size).map((sort) => resolve(sqlObject(sort['node'])))
  );
  if ([...keys].some((key) => !orderPrefix.has(key))) {
    return sourceError(
      'unsupported_sql',
      'DISTINCT ON requires its keys at the start of ORDER BY.',
      select
    );
  }
  return { keys, sorts: syntax.map((sort) => sourceSortField(names, sort, resolve)) };
}

export function filterDistinctOn(
  state: SqlCompilationState,
  scope: SqlScope,
  selected: readonly SqlTargetSelection[],
  select: PostgresAstNode
): SqlScope {
  const distinct = sqlList(select['distinctClause']);
  if (distinct.length === 0) return scope;
  const names = sourceNameScope(state, scope);
  const resolve = (node: PostgresAstNode): number => sortOrdinal(state, names, selected, node);
  const { keys, sorts } = bindDistinctOrder(names, resolve, select, distinct);
  const expression = sourceRowNumber(state.plan, {
    partitions: [...keys].map(sourceFieldExpression),
    sorts,
  });
  const numbered = projectComputedTargets(state, scope, [{ name: 'row_number', expression }]);
  const condition = predicateCall(state.plan, 'equal', [
    sourceFieldExpression(scope.entry.fields.length),
    predicateLiteral({ case: 'i64', value: 1n }),
  ]);
  return filterSourceRows(state, numbered, condition);
}
