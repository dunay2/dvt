import type { PostgresAstNode } from '../postgresAst.js';

import { sourceError, sqlObject } from './context.js';
import { readCteDeclarations } from './cteDeclarations.js';
import { sourceAlias } from './references.js';

type Cte = { query: PostgresAstNode; references: number };
type CteScope = ReadonlyMap<string, Cte>;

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
      range,
      'cte_reference'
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
    const definitions = readCteDeclarations(clause);
    const scope = new Map(enclosing);
    for (const { name, query: declaration } of definitions) {
      const query = sqlObject(this.normalize(declaration, scope, depth + 1));
      scope.set(name, { query, references: 0 });
    }
    const normalized = this.normalizeNode(select, scope, depth);
    if (definitions.some(({ name }) => scope.get(name)!.references !== 1))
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
