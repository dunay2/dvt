/** Resolve CTE names once without copying their syntax into every consumer. */
import type { PostgresAstNode } from '../postgresAst.js';

import { sourceError, sqlObject } from './context.js';
import { readCteDeclarations, type CteDeclaration } from './cteDeclarations.js';
import { sourceAlias } from './references.js';

export type Cte = CteDeclaration & { references: number };
type CteScope = ReadonlyMap<string, Cte>;

function visibleCte(range: PostgresAstNode, scope: CteScope): Cte | undefined {
  if (range['catalogname'] != null || range['schemaname'] != null) return;
  const name = range['relname'];
  return typeof name === 'string' ? scope.get(name) : undefined;
}

class CteExpansion {
  private remaining = 16_384;
  readonly references = new Map<PostgresAstNode, Cte>();

  visit(value: unknown, scope: CteScope, depth: number): void {
    if (value == null || typeof value !== 'object') return;
    if (--this.remaining < 0 || depth > 128)
      sourceError('unsupported_sql', 'SQL exceeds the CTE expansion budget.');
    if (Array.isArray(value)) return value.forEach((child) => this.visit(child, scope, depth + 1));
    const node = sqlObject(value);
    if (node['withClause'] != null) return this.visitWith(node, scope, depth);
    if (node['RangeVar'] != null) return this.bind(node, sqlObject(node['RangeVar']), scope);
    Object.values(node).forEach((child) => this.visit(child, scope, depth + 1));
  }

  private bind(node: PostgresAstNode, range: PostgresAstNode, scope: CteScope): void {
    const cte = visibleCte(range, scope);
    if (!cte) return;
    if (range['inh'] === false)
      return sourceError('unsupported_sql', 'ONLY is not valid for a CTE.', range, 'cte_reference');
    sourceAlias(range['alias']);
    cte.references += 1;
    this.references.set(node, cte);
  }

  private visitWith(node: PostgresAstNode, enclosing: CteScope, depth: number): void {
    const { withClause, ...select } = node;
    const clause = sqlObject(withClause);
    const definitions = readCteDeclarations(clause);
    const scope = new Map(enclosing);
    for (const definition of definitions) {
      this.visit(definition.query, scope, depth + 1);
      scope.set(definition.name, { ...definition, references: 0 });
    }
    this.visit(select, scope, depth);
    if (definitions.some(({ name }) => scope.get(name)!.references === 0))
      sourceError(
        'unsupported_sql',
        'Each declared CTE must be used by the compiled query.',
        clause
      );
  }
}

/** Share the lexical binding between authority checks and plan construction. */
export function inspectPostgresModelCtes(ast: PostgresAstNode): ReadonlyMap<PostgresAstNode, Cte> {
  const visitor = new CteExpansion();
  visitor.visit(ast, new Map(), 0);
  return visitor.references;
}
