/** Lower only the group-index convention validated by the shared AggregateRel schema. */
import type { AggregateRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { aggregateGrouping } from '@dvt/substrait-analysis';

import { dvtSubstraitExpressionReader } from '../substraitExpressionReader.js';

import { aggregateSql } from './aggregates.js';
import { aggregateOperandScope, expressionSql } from './expressions.js';
import type { RelationBody } from './relationTargetList.js';
import { inputRange, type ExpressionScope, type SqlBinding } from './scope.js';

function simpleMeasure({ measure, filter }: AggregateRel['measures'][number]): boolean {
  if (!measure || filter != null) return false;
  return measure.arguments.every(({ argType }) => {
    if (argType.case !== 'value') return false;
    const operand = argType.value.rexType;
    return (
      dvtSubstraitExpressionReader.fieldOrdinal(
        operand.case === 'cast' ? operand.value.input : argType.value
      ) != null
    );
  });
}

export function isDirectGrouping(group: AggregateRel): boolean {
  return (
    aggregateGrouping(group) === 'single' &&
    group.groupingExpressions.length > 0 &&
    group.groupingExpressions.every(
      (expr) => dvtSubstraitExpressionReader.fieldOrdinal(expr) != null
    ) &&
    group.measures.every(simpleMeasure)
  );
}

export function groupingSql(
  aggregate: AggregateRel,
  scope: ExpressionScope,
  input: SqlBinding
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
