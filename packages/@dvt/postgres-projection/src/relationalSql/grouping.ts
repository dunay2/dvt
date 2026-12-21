/** Lower only the group-index convention validated by the shared AggregateRel schema. */
import type { AggregateRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { aggregateGrouping } from '@dvt/substrait-analysis';

import { aggregateSql } from './aggregates.js';
import { aggregateOperandScope, expressionSql } from './expressions.js';
import type { RelationBody } from './relationTargetList.js';
import { inputRange, type ExpressionScope, type SqlInput } from './scope.js';

export function groupingSql(
  aggregate: AggregateRel,
  scope: ExpressionScope,
  input: SqlInput
): RelationBody {
  const grouping = aggregateGrouping(aggregate);
  const groups = aggregate.groupingExpressions.map(
    (expression) => expressionSql(expression, scope, aggregateOperandScope).ast
  );
  const measures = aggregate.measures.map((measure) => aggregateSql(measure, scope));
  const columns = [...groups, ...measures];
  const from = [inputRange(input, 'i0')];
  if (grouping === 'single')
    return { columns, from, clauses: groups.length === 0 ? {} : { groupClause: groups } };
  const total = { GroupingSet: { kind: 'GROUPING_SET_EMPTY' } };
  const groupingSet = { GroupingSet: { kind: 'GROUPING_SET_SETS', content: [...groups, total] } };
  return {
    columns: [...columns, { GroupingFunc: { args: groups } }],
    from,
    clauses: { groupClause: [groupingSet] },
  };
}
