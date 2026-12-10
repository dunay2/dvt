import type { PostgresAstNode } from '../postgresAst.js';

import { integerText, sourceError, sqlList, sqlObject } from './context.js';

export type AntiSource = Readonly<{ from: unknown; predicate: PostgresAstNode }>;
const innerFields = new Set(['targetList', 'fromClause', 'whereClause', 'op', 'limitOption']);

function isOne(targets: unknown): boolean {
  const items = sqlList(targets);
  if (items.length !== 1) return false;
  const item = sqlObject(sqlObject(items[0])['ResTarget']);
  const literal = sqlObject(item['val'])['A_Const'];
  return literal != null && integerText(sqlObject(literal)) === '1';
}

function readAntiSelect(link: PostgresAstNode): AntiSource {
  const select = sqlObject(sqlObject(link['subselect'])['SelectStmt']);
  if (Object.keys(select).some((key) => !innerFields.has(key)))
    return sourceError(
      'unsupported_sql',
      'Additional NOT EXISTS clauses are outside the source profile.',
      select
    );
  if (select['op'] != null && select['op'] !== 'SETOP_NONE')
    return sourceError('unsupported_sql', 'NOT EXISTS requires one SELECT.', select);
  if (!isOne(select['targetList']))
    return sourceError(
      'unsupported_sql',
      'The admitted NOT EXISTS projection is SELECT 1.',
      select
    );
  const sources = sqlList(select['fromClause']);
  if (sources.length !== 1 || select['whereClause'] == null)
    return sourceError('unsupported_sql', 'NOT EXISTS requires one input and a predicate.', select);
  return { from: sources[0], predicate: sqlObject(select['whereClause']) };
}

export function readNegatedExists(node: PostgresAstNode): AntiSource | null {
  if (node['BoolExpr'] == null) return null;
  const boolean = sqlObject(node['BoolExpr']);
  if (boolean['boolop'] !== 'NOT_EXPR') return null;
  const args = sqlList(boolean['args']);
  if (args.length !== 1) return null;
  const candidate = sqlObject(args[0])['SubLink'];
  if (candidate == null) return null;
  const link = sqlObject(candidate);
  return link['subLinkType'] === 'EXISTS_SUBLINK' ? readAntiSelect(link) : null;
}
