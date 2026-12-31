/** Resolve one lateral SELECT without exposing its local aliases or internal row ordinals. */
import { JoinRel_JoinType } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  sourceError,
  sourceNameScope,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { filterSourceRows } from './filterRelation.js';
import { combineSqlSources, type SourceJoin } from './joins.js';
import { identifyOuterRows, applyLateralRange, lateralBounds } from './lateralRange.js';
import { sourcePredicate } from './predicates.js';
import { mergeSourceScopes, sourceAlias } from './references.js';
import { admitSelect, admitSelectClauses } from './selectClauses.js';
import { selectSourceTargets, projectSourceTargets, type SqlTargetSelection } from './selection.js';

type LateralInput = Readonly<{
  left: SqlScope;
  range: PostgresAstNode;
  bind: (source: PostgresAstNode) => SqlScope;
  join: SourceJoin | undefined;
}>;

function lateralSelect(range: PostgresAstNode): PostgresAstNode {
  const query = sqlObject(range['subquery']);
  const select = admitSelect(query);
  // Top-level WITH scope is resolved by the compilation state. Do not lose a local clause.
  admitSelectClauses(sqlObject(query['SelectStmt']));
  const rejected = [
    ['distinctClause', 'groupClause', 'windowClause'].some(
      (key) => sqlList(select[key]).length > 0
    ),
    select['havingClause'] != null,
    sqlList(select['fromClause']).length !== 1,
  ];
  if (rejected.some(Boolean))
    return sourceError(
      'unsupported_sql',
      'A lateral SELECT requires a single source and direct columns.',
      range
    );
  return select;
}

function isTrue(predicate: PostgresAstNode): boolean {
  const literal = predicate['A_Const'] as { boolval?: { boolval?: boolean } } | undefined;
  return literal?.boolval?.boolval === true;
}

function requiresOuterRow(
  join: SourceJoin | undefined,
  bounds: ReturnType<typeof lateralBounds>
): boolean {
  if (!join || join.type === JoinRel_JoinType.INNER) return false;
  if (join.type !== JoinRel_JoinType.LEFT || !isTrue(join.predicate))
    return sourceError(
      'unsupported_sql',
      'Only ON TRUE can preserve a missing row in an outer lateral join.'
    );
  if (bounds === null) return true;
  if (bounds.offset !== 0n || bounds.end === 0n)
    return sourceError('unsupported_sql', 'An outer lateral range must retain the first row.');
  return true;
}

function localScope(outer: SqlScope, right: SqlScope): SqlScope {
  const locals = new Set(right.bindings.map((b) => b.name));
  return {
    ...outer,
    bindings: outer.bindings.map((b) => (locals.has(b.name) ? { ...b, qualifiedOnly: true } : b)),
  };
}

function localJoin(select: PostgresAstNode, preserve: boolean): SourceJoin | undefined {
  const where = select['whereClause'];
  if (where == null && !preserve) return undefined;
  return {
    type: preserve ? JoinRel_JoinType.LEFT : JoinRel_JoinType.INNER,
    predicate: where == null ? { A_Const: { boolval: { boolval: true } } } : sqlObject(where),
  };
}

function exposeSelection(
  state: SqlCompilationState,
  input: LateralInput,
  scope: SqlScope,
  selected: readonly SqlTargetSelection[]
): SqlScope {
  const { left, range, join } = input;
  const qualifier = sourceAlias(range['alias']);
  const columns = selected.map(({ name }, ordinal) => ({ name, ordinal, qualifier }));
  const bindings = mergeSourceScopes(left, { bindings: columns });
  const visible = left.entry.fields.map((f) => ({
    name: f.displayName!,
    ordinal: f.outputOrdinal,
  }));
  const projected = projectSourceTargets(state, scope, [...visible, ...selected]);
  const output = { ...projected, bindings };
  if (!join || isTrue(join.predicate)) return output;
  const condition = sourcePredicate(state, sourceNameScope(state, output), join.predicate);
  return filterSourceRows(state, output, condition);
}

export function bindLateralSource(state: SqlCompilationState, input: LateralInput): SqlScope {
  const { left, range, join, bind } = input;
  const select = lateralSelect(range);
  const bounds = lateralBounds(select);
  const preserve = requiresOuterRow(join, bounds);
  const outer = bounds ? identifyOuterRows(state, left) : left;
  const right = bind(sqlObject(sqlList(select['fromClause'])[0]));
  const scope = combineSqlSources(
    state,
    localScope(outer, right),
    right,
    localJoin(select, preserve)
  );
  const local = scope.bindings.filter((b) => b.ordinal >= outer.entry.fields.length);
  const selected = selectSourceTargets(
    state,
    { entry: scope.entry, bindings: local },
    select['targetList'],
    { computed: undefined, outputNames: undefined }
  );
  const limited = applyLateralRange(state, scope, {
    selected,
    select,
    bounds,
    occurrence: left.entry.fields.length,
  });
  return exposeSelection(state, input, limited, selected);
}
