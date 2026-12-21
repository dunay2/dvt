import type { PostgresAstNode } from '../postgresAst.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { sqlIdentifier } from './references.js';

export type CteDeclaration = Readonly<{
  name: string;
  query: PostgresAstNode;
  columns: readonly string[];
}>;
const declarationKeys = new Set([
  'aliascolnames',
  'ctename',
  'ctematerialized',
  'ctequery',
  'location',
]);

function readDeclaration(item: unknown): CteDeclaration {
  const cte = sqlObject(sqlObject(item)['CommonTableExpr']);
  if (Object.keys(cte).some((key) => !declarationKeys.has(key)))
    sourceError('unsupported_sql', 'Extended CTE clauses are outside the source profile.', cte);
  if (cte['ctematerialized'] !== 'CTEMaterializeDefault')
    sourceError(
      'unsupported_sql',
      'Explicit CTE materialization is outside the source profile.',
      cte
    );
  const name = cte['ctename'];
  if (typeof name !== 'string' || name.length === 0)
    return sourceError('unsupported_sql', 'A CTE requires a name.', cte);
  const query = sqlObject(cte['ctequery']);
  if (query['SelectStmt'] == null)
    return sourceError('unsupported_sql', 'Model CTEs require a read-only SELECT.', cte);
  const columns = sqlList(cte['aliascolnames']).map(sqlIdentifier);
  if (new Set(columns).size !== columns.length)
    return sourceError('ambiguous_reference', 'CTE column names must be unique.', cte);
  return { name, query, columns };
}

export function readCteDeclarations(clause: PostgresAstNode): readonly CteDeclaration[] {
  if (clause['recursive'] === true)
    return sourceError(
      'unsupported_sql',
      'Recursive CTEs require a different semantic relation.',
      clause
    );
  const definitions = sqlList(clause['ctes']).map(readDeclaration);
  if (definitions.length === 0)
    return sourceError('unsupported_sql', 'WITH requires at least one CTE.', clause);
  if (new Set(definitions.map(({ name }) => name)).size !== definitions.length)
    return sourceError('ambiguous_reference', 'CTE names must be unique in the SELECT.', clause);
  return definitions;
}
