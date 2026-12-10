import type { PostgresAstNode } from '../postgresAst.js';

import { sourceError, sqlList, sqlObject } from './context.js';
import { sourceAlias } from './references.js';

type Cte = { query: PostgresAstNode; references: number };
type CteScope = ReadonlyMap<string, Cte>;
const declarationKeys = new Set(['ctename', 'ctematerialized', 'ctequery', 'location']);

function assertDeclaration(cte: PostgresAstNode): void {
  if (Object.keys(cte).some((key) => !declarationKeys.has(key)))
    sourceError(
      'unsupported_sql',
      'CTE column lists and extended clauses are outside the source profile.',
      cte
    );
  if (cte['ctematerialized'] !== 'CTEMaterializeDefault')
    sourceError(
      'unsupported_sql',
      'Explicit CTE materialization is outside the source profile.',
      cte
    );
  if (sqlObject(cte['ctequery'])['SelectStmt'] == null)
    sourceError('unsupported_sql', 'Model CTEs require a read-only SELECT.', cte);
}

function visibleCte(range: PostgresAstNode, scope: CteScope): Cte | undefined {
  if (range['catalogname'] != null || range['schemaname'] != null) return;
  const name = range['relname'];
  return typeof name === 'string' ? scope.get(name) : undefined;
}

function useCte(range: PostgresAstNode, cte: Cte): PostgresAstNode {
  if (range['inh'] === false || cte.references > 0)
    return sourceError(
      'unsupported_sql',
      'Only a single ordinary reference to each CTE is admitted.',
      range
    );
  cte.references += 1;
  return {
    RangeSubselect: {
      subquery: cte.query,
      alias: { aliasname: sourceAlias(range['alias']) ?? range['relname'] },
    },
  };
}

class CteExpansion {
  private remaining = 16_384;

  public normalize(value: unknown, scope: CteScope, depth: number): unknown {
    if (value == null || typeof value !== 'object') return value;
    this.remaining -= 1;
    if (this.remaining < 0 || depth > 128)
      return sourceError('unsupported_sql', 'SQL exceeds the CTE expansion budget.');
    if (Array.isArray(value)) return value.map((child) => this.normalize(child, scope, depth + 1));
    const node = sqlObject(value);
    if (node['withClause'] != null) return this.expandWith(node, scope, depth);
    return this.normalizeNode(node, scope, depth);
  }

  private normalizeNode(node: PostgresAstNode, scope: CteScope, depth: number): PostgresAstNode {
    if (node['RangeVar'] != null) {
      const range = sqlObject(node['RangeVar']);
      const cte = visibleCte(range, scope);
      if (cte != null) return useCte(range, cte);
    }
    return Object.fromEntries(
      Object.entries(node).map(([key, child]) => [key, this.normalize(child, scope, depth + 1)])
    );
  }

  private expandWith(node: PostgresAstNode, enclosing: CteScope, depth: number): PostgresAstNode {
    const { withClause, ...select } = node;
    const clause = sqlObject(withClause);
    if (clause['recursive'] === true)
      return sourceError(
        'unsupported_sql',
        'Recursive CTEs require a different semantic relation.',
        clause
      );
    const definitions = sqlList(clause['ctes']);
    if (definitions.length === 0)
      return sourceError('unsupported_sql', 'WITH requires at least one CTE.', clause);
    const scope = new Map(enclosing);
    const names = new Set<string>();
    for (const item of definitions) {
      const cte = sqlObject(sqlObject(item)['CommonTableExpr']);
      assertDeclaration(cte);
      const name = cte['ctename'];
      if (typeof name !== 'string' || names.has(name))
        return sourceError('ambiguous_reference', 'CTE names must be unique in the SELECT.', cte);
      const query = sqlObject(this.normalize(cte['ctequery'], scope, depth + 1));
      scope.set(name, { query, references: 0 });
      names.add(name);
    }
    const normalized = this.normalizeNode(select, scope, depth);
    if ([...names].some((name) => scope.get(name)!.references !== 1))
      return sourceError(
        'unsupported_sql',
        'Each declared CTE must be used by the compiled query.',
        clause
      );
    return normalized;
  }
}

/** Reuse the same lexical CTE semantics for Model editor and SQL worksheet conversion. */
export function normalizePostgresModelCtes(ast: PostgresAstNode): PostgresAstNode {
  return sqlObject(new CteExpansion().normalize(ast, new Map(), 0));
}
