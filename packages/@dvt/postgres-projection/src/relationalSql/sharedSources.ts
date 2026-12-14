/** Lower each shared PlanRel once. Only ReferenceRel uses its SQL name. */
import type { IndexedRelation } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';

import type { SqlInput } from './scope.js';

function sourceName(ordinal: number, taken: ReadonlySet<string>): string {
  let suffix = 0;
  let name = 'raven_cte_' + ordinal;
  while (taken.has(name)) name = 'raven_cte_' + ordinal + '_' + ++suffix;
  return name;
}

export class SharedSources {
  private readonly names = new Map<number, string>();
  private readonly definitions = new Map<number, PostgresAstNode>();
  private readonly taken: ReadonlySet<string>;
  constructor(reserved: readonly string[] = []) {
    this.taken = new Set(reserved);
  }

  inputs(entry: IndexedRelation, rendered: ReadonlyMap<string, SqlInput>): SqlInput[] {
    const inputs = entry.inputs.map((id) => rendered.get(id)!);
    const variant = entry.relation.relType;
    if (variant.case !== 'reference') return inputs;
    const ordinal = variant.value.subtreeOrdinal;
    const input = inputs[0]!;
    const name = this.names.get(ordinal) ?? sourceName(ordinal, this.taken);
    this.names.set(ordinal, name);
    this.definitions.set(ordinal, input.ast);
    return [{ ...input, sharedName: name }];
  }

  wrap(ast: PostgresAstNode): PostgresAstNode {
    if (!this.definitions.size) return ast;
    const ctes = [...this.definitions]
      .sort(([a], [b]) => a - b)
      .map(([ordinal, ctequery]) => ({
        CommonTableExpr: {
          ctename: this.names.get(ordinal)!,
          ctematerialized: 'CTEMaterializeDefault',
          ctequery,
        },
      }));
    return { SelectStmt: { ...(ast['SelectStmt'] as PostgresAstNode), withClause: { ctes } } };
  }
}
