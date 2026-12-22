/** Bind references in HAVING and grouped projections to one set of keys and measures. */
import {
  AggregateRel_MeasureSchema,
  type AggregateRel_Measure,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { equals } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';

import { sourceBudget, sourceNameScope, sqlList, sqlObject, type SqlScope } from './context.js';
import { filterSourceRows } from './filterRelation.js';
import { bindGroupedMeasure, readGroupedMeasure } from './groupedMeasure.js';
import { selectedGroup, type GroupKey } from './groupingKeys.js';
import type { PredicateContext } from './predicateOperands.js';
import { sourcePredicate } from './predicates.js';

export type GroupMeasure = Readonly<{ name: string; value: AggregateRel_Measure }>;
export type GroupReferences = ReadonlyMap<PostgresAstNode, number>;

function predicateChildren(node: PostgresAstNode): readonly unknown[] {
  if (node['A_Expr'] != null) {
    const comparison = sqlObject(node['A_Expr']);
    return [comparison['lexpr'], comparison['rexpr']];
  }
  if (node['BoolExpr'] != null) return sqlList(sqlObject(node['BoolExpr'])['args']);
  if (node['NullTest'] != null) return [sqlObject(node['NullTest'])['arg']];
  if (node['TypeCast'] != null) return [sqlObject(node['TypeCast'])['arg']];
  return [];
}

function measureOrdinal(measures: GroupMeasure[], measure: GroupMeasure): number {
  const existing = measures.findIndex(({ value }) =>
    equals(AggregateRel_MeasureSchema, value, measure.value)
  );
  if (existing >= 0) return existing;
  measures.push(measure);
  return measures.length - 1;
}

type GroupCall = Readonly<{
  node: PostgresAstNode;
  measure: ReturnType<typeof readGroupedMeasure>;
}>;

export function groupCalls(
  state: PredicateContext['state'],
  roots: readonly PostgresAstNode[]
): readonly GroupCall[] {
  const pending = [...roots];
  const calls: GroupCall[] = [];
  while (pending.length > 0) {
    sourceBudget(state);
    const node = pending.pop()!;
    if (node['FuncCall'] != null) calls.push({ node, measure: readGroupedMeasure(node) });
    else pending.push(...predicateChildren(node).map(sqlObject));
  }
  return calls;
}

export function bindGroupReferences(
  context: PredicateContext,
  keys: readonly GroupKey[],
  measures: GroupMeasure[],
  calls: readonly GroupCall[]
): GroupReferences {
  const ordinals = new Map<PostgresAstNode, number>();
  for (const { node, measure: call } of calls) {
    if (call) {
      const value = bindGroupedMeasure(context, call);
      const ordinal = measureOrdinal(measures, { name: call.name, value });
      ordinals.set(node, keys.length + ordinal);
    } else {
      ordinals.set(node, selectedGroup(context, keys, node).ordinal);
    }
  }
  return ordinals;
}

export function applyGroupedHaving(
  state: PredicateContext['state'],
  grouped: SqlScope,
  predicate: PostgresAstNode | undefined,
  groupedOrdinals: GroupReferences
): SqlScope {
  if (!predicate) return grouped;
  const scope = { ...sourceNameScope(state, grouped), groupedOrdinals };
  return filterSourceRows(state, grouped, sourcePredicate(state, scope, predicate));
}
