/** Resolve detail keys and GROUPING in the original input scope, before binding measures. */
import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { equals } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';

import { bindCalculatedTarget } from './calculatedTargets.js';
import { sourceError, sqlList, sqlObject } from './context.js';
import type { PredicateContext } from './predicateOperands.js';
import { resolveSourceOrdinal, sourceFieldExpression, sqlColumnParts } from './references.js';
import type { SqlTargetSelection } from './selection.js';

export type GroupKey = Readonly<{ name: string; expression: Expression; inputOrdinal?: number }>;

function bindGroupKey(context: PredicateContext, node: PostgresAstNode): GroupKey {
  if (node['ColumnRef'] != null) {
    const inputOrdinal = resolveSourceOrdinal(context.state, context.scope, node);
    return {
      inputOrdinal,
      expression: sourceFieldExpression(inputOrdinal),
      name: sqlColumnParts(node).at(-1)!,
    };
  }
  const expression = bindCalculatedTarget(context, node);
  if (expression != null) return expression;
  return sourceError(
    'unsupported_sql',
    'Expected a direct field or an admitted grouping expression.',
    node
  );
}

export type GroupKeys = Readonly<{ keys: readonly GroupKey[]; withTotal: boolean }>;

function isEmptyGroup(node: PostgresAstNode): boolean {
  if (node['GroupingSet'] == null) return false;
  const set = sqlObject(node['GroupingSet']);
  return set['kind'] === 'GROUPING_SET_EMPTY' && sqlList(set['content']).length === 0;
}

function detailOfPair(set: PostgresAstNode): PostgresAstNode | undefined {
  const items = sqlList(set['content']).map(sqlObject);
  if (items.length !== 2) return undefined;
  if (!items.some(isEmptyGroup)) return undefined;
  return items.find((item) => item['ColumnRef'] != null);
}

export function bindGroupKeys(context: PredicateContext, nodes: readonly unknown[]): GroupKeys {
  const values = nodes.map(sqlObject);
  const grouping = values.find((node) => node['GroupingSet'] != null);
  if (!grouping)
    return { keys: values.map((node) => bindGroupKey(context, node)), withTotal: false };
  const set = sqlObject(grouping['GroupingSet']);
  if (values.length !== 1 || set['kind'] !== 'GROUPING_SET_SETS')
    return sourceError(
      'unsupported_sql',
      'Only a single GROUPING SETS clause is supported.',
      grouping
    );
  const field = detailOfPair(set);
  if (!field)
    return sourceError(
      'unsupported_sql',
      'Expected a single grouping key and its grand total.',
      grouping
    );
  return { keys: [bindGroupKey(context, field)], withTotal: true };
}

export function assertGroupingTarget(
  context: PredicateContext,
  grouping: GroupKeys,
  node: PostgresAstNode
): void {
  const call = sqlObject(node['GroupingFunc']);
  const args = sqlList(call['args']);
  if (!grouping.withTotal || args.length !== 1)
    return sourceError(
      'unsupported_sql',
      'GROUPING requires a detail key and a grand total.',
      call
    );
  const ordinal = resolveSourceOrdinal(context.state, context.scope, sqlObject(args[0]));
  if (ordinal !== grouping.keys[0]!.inputOrdinal)
    return sourceError('unsupported_sql', 'GROUPING must refer to the detail key.', call);
}

export function selectedGroup(
  context: PredicateContext,
  keys: readonly GroupKey[],
  node: PostgresAstNode
): SqlTargetSelection {
  const key = bindGroupKey(context, node);
  const ordinal = keys.findIndex(({ expression }) =>
    equals(ExpressionSchema, key.expression, expression)
  );
  if (ordinal < 0)
    return sourceError(
      'unsupported_sql',
      'Every nonaggregate target must match a grouping expression.',
      node
    );
  return { name: key.name, ordinal };
}
