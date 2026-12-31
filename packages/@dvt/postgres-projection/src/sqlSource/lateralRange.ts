/** Bound a lateral result per outer occurrence using the existing canonical window and filter. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';

import { projectComputedTargets } from './computedTargets.js';
import {
  sourceError,
  sourceNameScope,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { filterSourceRows } from './filterRelation.js';
import { MAX_FETCH_BOUND, exactFetchBound, sortOrdinal, sourceSortField } from './ordering.js';
import { predicateCall, predicateLiteral } from './predicateExpressions.js';
import { sourceFieldExpression } from './references.js';
import type { SqlTargetSelection } from './selection.js';
import { sourceRowNumber } from './windowTargets.js';

type Bounds = Readonly<{ offset: bigint; end: bigint | null }>;
type LocalOrder = Readonly<{
  select: PostgresAstNode;
  selected: readonly SqlTargetSelection[];
  occurrence: number;
  bounds: Bounds | null;
}>;

export function lateralBounds(select: PostgresAstNode): Bounds | null {
  const offset = exactFetchBound(select['limitOffset']) ?? 0n;
  const count = exactFetchBound(select['limitCount']);
  if (count === null && offset === 0n) return null;
  const end = count === null ? null : offset + count;
  if (end !== null && end > MAX_FETCH_BOUND)
    return sourceError(
      'unsupported_sql',
      'The lateral selection exceeds the signed i64 range.',
      select
    );
  if (!sqlList(select['sortClause']).length)
    return sourceError('unsupported_sql', 'A lateral range requires a local ORDER BY.', select);
  return { offset, end };
}

export function identifyOuterRows(state: SqlCompilationState, left: SqlScope): SqlScope {
  return projectComputedTargets(state, left, [
    {
      name: 'outer_occurrence',
      expression: sourceRowNumber(state.plan, { partitions: [], sorts: [] }),
    },
  ]);
}

function rankCondition(
  state: SqlCompilationState,
  ordinal: number,
  { offset, end }: Bounds
): Expression {
  const compare = (op: string, n: bigint): Expression =>
    predicateCall(state.plan, op, [
      sourceFieldExpression(ordinal),
      predicateLiteral({ case: 'i64', value: n }),
    ]);
  if (end === null) return compare('gt', offset);
  if (offset === 0n) return compare('lte', end);
  return predicateCall(state.plan, 'and', [compare('gt', offset), compare('lte', end)]);
}

export function applyLateralRange(
  state: SqlCompilationState,
  scope: SqlScope,
  order: LocalOrder
): SqlScope {
  const { select, selected, occurrence, bounds } = order;
  const names = sourceNameScope(state, scope);
  const resolve = (node: PostgresAstNode): number => sortOrdinal(state, names, selected, node);
  const sorts = sqlList(select['sortClause']).map((item) =>
    sourceSortField(names, sqlObject(sqlObject(item)['SortBy']), resolve)
  );
  // Validate every ORDER BY even when an unbounded subquery has no range to apply.
  if (!bounds) return scope;
  const expression = sourceRowNumber(state.plan, {
    partitions: [sourceFieldExpression(occurrence)],
    sorts,
  });
  const numbered = projectComputedTargets(state, scope, [{ name: 'lateral_position', expression }]);
  return filterSourceRows(state, numbered, rankCondition(state, scope.entry.fields.length, bounds));
}
