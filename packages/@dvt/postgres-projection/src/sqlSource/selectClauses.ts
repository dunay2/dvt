/** Common SELECT admission before either an ordinary or a correlated source binds fields. */
import type { PostgresAstNode } from '../postgresAst.js';

import { sourceError, sqlList, sqlObject } from './context.js';

const selectFields = new Set([
  'distinctClause',
  'intoClause',
  'targetList',
  'fromClause',
  'whereClause',
  'groupClause',
  'groupDistinct',
  'havingClause',
  'windowClause',
  'valuesLists',
  'sortClause',
  'limitOffset',
  'limitCount',
  'limitOption',
  'lockingClause',
  'withClause',
  'op',
  'all',
  'larg',
  'rarg',
]);
export function admitSelectClauses(select: PostgresAstNode): void {
  if (select['all'] === true) sourceError('unsupported_sql', 'Unexpected ALL on SELECT.', select);
  const rejected = [
    Object.keys(select).some((key) => !selectFields.has(key)),
    ['valuesLists', 'lockingClause'].some((key) => sqlList(select[key]).length > 0),
    ['intoClause', 'withClause', 'larg', 'rarg'].some((key) => select[key] != null),
  ];
  if (rejected.some(Boolean))
    sourceError(
      'unsupported_sql',
      'SELECT contains a construct outside the admitted Model source profile.',
      select
    );
}

function admitSelectModifiers(select: PostgresAstNode): void {
  const rejected = [
    select['groupDistinct'] === true,
    ![undefined, 'LIMIT_OPTION_DEFAULT', 'LIMIT_OPTION_COUNT'].includes(
      select['limitOption'] as string | undefined
    ),
  ];
  if (rejected.some(Boolean))
    sourceError(
      'unsupported_sql',
      'SELECT contains a construct outside the admitted Model source profile.',
      select
    );
}

export function admitSelect(node: PostgresAstNode): PostgresAstNode {
  if (Object.keys(node).length !== 1 || node['SelectStmt'] == null)
    return sourceError('unsupported_sql', 'Exactly one SELECT source is required.', node);
  const { withClause: _with, ...select } = sqlObject(node['SelectStmt']);
  admitSelectModifiers(select);
  return select;
}
