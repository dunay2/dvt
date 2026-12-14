/** Decide whether a rejected model expression can safely use the standalone worksheet. */
import type { ModelSqlDiagnostic } from '@dvt/contracts';
import type { ModelSqlSourceInput, PostgresAstNode } from '@dvt/postgres-projection';

import { hasPostgresSqlParameters } from './postgresSqlParameters.js';
import { worksheetAstObject, type WorksheetAstObject } from './worksheetCanvasModelAst.js';

type ModelSqlScope = ReadonlySet<string>;
type ScopedModelSqlValue = readonly [value: unknown, inputs: ModelSqlScope];

function isLogicalRange(node: object, names: ReadonlySet<string>): boolean {
  const range = worksheetAstObject(worksheetAstObject(node)?.['RangeVar']);
  if (range == null) return false;
  const { catalogname, schemaname, relname } = range;
  return catalogname == null && schemaname == null && names.has(String(relname));
}

function withoutCteName(inputs: ModelSqlScope, cte: WorksheetAstObject): ModelSqlScope {
  const name = String(cte['ctename']);
  if (!inputs.has(name)) return inputs;
  const visible = new Set(inputs);
  visible.delete(name);
  return visible;
}

function modelSqlWithChildren(
  node: object,
  clause: WorksheetAstObject,
  inputs: ModelSqlScope
): ScopedModelSqlValue[] {
  const definitions = clause['ctes'];
  const ctes = Array.isArray(definitions)
    ? definitions
        .map((item) => worksheetAstObject(worksheetAstObject(item)?.['CommonTableExpr']))
        .filter((cte) => cte != null)
    : [];
  let visible = clause['recursive'] === true ? ctes.reduce(withoutCteName, inputs) : inputs;
  const children: ScopedModelSqlValue[] = [];
  for (const cte of ctes) {
    children.push([cte['ctequery'], visible]);
    visible = withoutCteName(visible, cte);
  }
  for (const [key, child] of Object.entries(node)) {
    if (key !== 'withClause') children.push([child, visible]);
  }
  return children;
}

function referencesPreparedInput(ast: PostgresAstNode, inputs: ModelSqlScope): boolean {
  const pending: ScopedModelSqlValue[] = [[ast, inputs]];
  while (pending.length > 0) {
    const [value, visible] = pending.pop()!;
    if (value == null || typeof value !== 'object') continue;
    if (isLogicalRange(value, visible)) return true;
    const clause = worksheetAstObject(worksheetAstObject(value)?.['withClause']);
    const children: ScopedModelSqlValue[] = clause
      ? modelSqlWithChildren(value, clause, visible)
      : Object.values(value).map((child) => [child, visible]);
    pending.push(...children);
  }
  return false;
}

export function canExecuteWorkspaceSql(
  diagnostics: readonly ModelSqlDiagnostic[],
  ast: PostgresAstNode | undefined,
  inputs: readonly ModelSqlSourceInput[]
): boolean {
  if (ast == null || hasPostgresSqlParameters(ast)) return false;
  if (!diagnostics.every(({ code }) => code === 'unknown_input' || code === 'unsupported_sql'))
    return false;
  const names = new Set(inputs.flatMap(({ sqlName, aliases }) => [sqlName, ...(aliases ?? [])]));
  return !referencesPreparedInput(ast, names);
}
