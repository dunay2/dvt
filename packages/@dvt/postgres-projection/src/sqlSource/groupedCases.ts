/** Project searched conditionals after HAVING with the same bound grouping references. */
import type { PostgresAstNode } from '../postgresAst.js';

import { projectComputedTargets } from './computedTargets.js';
import { sourceNameScope, sqlObject, type SqlCompilationState, type SqlScope } from './context.js';
import { bindExactCase, readExactCase, type ExactCase } from './exactCase.js';
import type { GroupReferences } from './groupedHaving.js';
import type { SqlTargetSelection } from './selection.js';

type GroupedCases = ReadonlyMap<number, ExactCase>;

export function readGroupedCases(
  targets: readonly PostgresAstNode[]
): Readonly<{ cases: GroupedCases; inputs: PostgresAstNode[] }> {
  const cases = new Map<number, ExactCase>();
  const inputs: PostgresAstNode[] = [];
  for (const [index, target] of targets.entries()) {
    if (target['CaseExpr'] == null) continue;
    const value = readExactCase(sqlObject(target['CaseExpr']));
    cases.set(index, value);
    for (const arm of value.conditions) inputs.push(arm.predicate, arm.result);
    if (value.fallback) inputs.push(value.fallback);
  }
  return { cases, inputs };
}

type Selections = ReadonlyMap<number, SqlTargetSelection>;
type Projection = Readonly<{ computed: Selections; cases: GroupedCases }>;

export function projectGroupedCases(
  state: SqlCompilationState,
  grouped: SqlScope,
  { cases, computed: direct }: Projection,
  groupedOrdinals: GroupReferences
): Readonly<{ scope: SqlScope; computed: Selections }> {
  if (!cases.size) return { scope: grouped, computed: direct };
  const computed = new Map(direct);
  const scope = { ...sourceNameScope(state, grouped), groupedOrdinals };
  const additions = Array.from(cases, ([index, node], position) => {
    const name = 'case';
    const ordinal = grouped.entry.fields.length + position;
    const expression = bindExactCase({ state, scope }, node);
    computed.set(index, { name, ordinal });
    return { name, expression };
  });
  return { scope: projectComputedTargets(state, grouped, additions), computed };
}
