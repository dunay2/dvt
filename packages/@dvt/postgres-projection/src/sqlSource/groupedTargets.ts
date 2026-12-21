/** Bind one PostgreSQL grouping and its aggregate outputs in the current input scope. */
import {
  AggregateRel_MeasureSchema,
  RelSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create, equals } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  appendSourceRelation,
  nextSourceRelation,
  sourceError,
  sourceNameScope,
  sourceOutputFields,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { applyGroupedHaving, prepareGroupedHaving, type GroupMeasure } from './groupedHaving.js';
import { bindGroupedMeasure, readGroupedMeasure } from './groupedMeasure.js';
import {
  assertGroupingTarget,
  bindGroupKeys,
  selectedGroup,
  type GroupKey,
  type GroupKeys,
} from './groupingKeys.js';
import type { PredicateContext } from './predicateOperands.js';
import { readOutputAlias, type SqlTargetSelection } from './selection.js';

function groupBindings(input: SqlScope, keys: readonly GroupKey[]): SqlScope['bindings'] {
  const ordinals = new Map(
    keys.flatMap(({ inputOrdinal }, ordinal) =>
      inputOrdinal == null ? [] : [[inputOrdinal, ordinal]]
    )
  );
  return input.bindings.flatMap((binding) => {
    const ordinal = ordinals.get(binding.ordinal);
    return ordinal == null ? [] : [{ ...binding, ordinal }];
  });
}

function groupScope(
  state: SqlCompilationState,
  scope: SqlScope,
  { keys, withTotal }: GroupKeys,
  measures: readonly GroupMeasure[]
): SqlScope {
  const binding = nextSourceRelation(state);
  const input = scope.entry;
  return {
    bindings: groupBindings(scope, keys),
    entry: appendSourceRelation(state, {
      binding,
      inputs: [input.binding.relationId],
      fields: sourceOutputFields(
        binding.relationId,
        [
          ...keys.map(({ name }) => name),
          ...measures.map(({ name }) => name),
          ...(withTotal ? ['grouping'] : []),
        ],
        keys.map(({ inputOrdinal }) =>
          inputOrdinal == null ? undefined : input.fields[inputOrdinal]?.fieldId
        )
      ),
      relation: create(RelSchema, {
        relType: {
          case: 'aggregate',
          value: {
            common: { relAnchor: binding.relAnchor },
            input: input.relation,
            groupingExpressions: keys.map(({ expression }) => expression),
            groupings: [
              { expressionReferences: keys.map((_key, ordinal) => ordinal) },
              ...(withTotal ? [{ expressionReferences: [] }] : []),
            ],
            measures: measures.map(({ value }) => value),
          },
        },
      }),
    }),
  };
}

/** Reuse the exact projected aggregate, including DISTINCT, operands and FILTER. */
function groupedOrderCalls(
  context: PredicateContext,
  clause: unknown
): readonly { node: PostgresAstNode; value: ReturnType<typeof bindGroupedMeasure> }[] {
  return sqlList(clause).flatMap((item) => {
    const node = sqlObject(sqlObject(sqlObject(item)['SortBy'])['node']);
    const call = readGroupedMeasure(node);
    return call ? [{ node, value: bindGroupedMeasure(context, call) }] : [];
  });
}

export function bindGroupedTargets(
  state: SqlCompilationState,
  scope: SqlScope,
  select: PostgresAstNode
): Readonly<{ scope: SqlScope; computed: ReadonlyMap<number, SqlTargetSelection> }> | null {
  const groupNodes = sqlList(select['groupClause']);
  const outputs = sqlList(select['targetList']).map((item) =>
    sqlObject(sqlObject(item)['ResTarget'])
  );
  const targets = outputs.map((item) => sqlObject(item['val']));
  const calls = targets.map(readGroupedMeasure);
  if (
    groupNodes.length === 0 &&
    calls.every((call) => call == null) &&
    select['havingClause'] == null
  )
    return null;
  if (sqlList(select['windowClause']).length > 0)
    return sourceError(
      'unsupported_sql',
      'Use a separate SELECT for windows over grouped output.',
      select
    );
  const context = { state, scope: sourceNameScope(state, scope) };
  const grouping = bindGroupKeys(context, groupNodes);
  const { keys } = grouping;
  const groupingTargets: number[] = [];
  const computed = new Map<number, SqlTargetSelection>();
  const measures: GroupMeasure[] = [];
  const orderCalls = groupedOrderCalls(context, select['sortClause']);
  for (const [index, node] of targets.entries()) {
    if (node['GroupingFunc'] != null) {
      assertGroupingTarget(context, grouping, node);
      groupingTargets.push(index);
      continue;
    }
    const call = calls[index];
    if (call == null) {
      computed.set(index, selectedGroup(context, keys, node));
      continue;
    }
    const value = bindGroupedMeasure(context, call);
    const orderBy = orderCalls
      .filter((sort) => equals(AggregateRel_MeasureSchema, sort.value, value))
      .map((sort) => sort.node);
    computed.set(index, { name: call.name, ordinal: keys.length + measures.length, orderBy });
    measures.push({
      name: readOutputAlias(outputs[index]!) ?? call.name,
      value,
    });
  }
  const having = prepareGroupedHaving(context, keys.length, measures, select['havingClause']);
  for (const index of groupingTargets)
    computed.set(index, { name: 'grouping', ordinal: keys.length + measures.length });
  const grouped = groupScope(state, scope, grouping, measures);
  return { scope: applyGroupedHaving(state, grouped, having), computed };
}
