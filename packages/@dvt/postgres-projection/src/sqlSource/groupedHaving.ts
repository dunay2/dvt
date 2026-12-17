/** Bind HAVING to canonical aggregate ordinals before writing the Aggregate relation. */
import {
  AggregateRel_MeasureSchema,
  type AggregateRel_Measure,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { equals } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';

import { sourceBudget, sourceNameScope, sqlList, sqlObject, type SqlScope } from './context.js';
import { filterSourceRows } from './filterRelation.js';
import { bindGroupedMeasure, readGroupedMeasure } from './groupedMeasure.js';
import type { PredicateContext } from './predicateOperands.js';
import { sourcePredicate } from './predicates.js';

export type GroupMeasure = Readonly<{ name: string; value: AggregateRel_Measure }>;
type Having = Readonly<{
  predicate: PostgresAstNode;
  aggregateOrdinals: ReadonlyMap<PostgresAstNode, number>;
}>;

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

export function prepareGroupedHaving(
  context: PredicateContext,
  groupCount: number,
  measures: GroupMeasure[],
  clause: unknown
): Having | null {
  if (clause == null) return null;
  const predicate = sqlObject(clause);
  const pending = [predicate];
  const aggregateOrdinals = new Map<PostgresAstNode, number>();
  while (pending.length > 0) {
    sourceBudget(context.state);
    const node = pending.pop()!;
    const call = readGroupedMeasure(node);
    if (call != null) {
      const value = bindGroupedMeasure(context, call);
      const ordinal = measureOrdinal(measures, { name: call.name, value });
      aggregateOrdinals.set(node, groupCount + ordinal);
    } else {
      pending.push(...predicateChildren(node).map(sqlObject));
    }
  }
  return { predicate, aggregateOrdinals };
}

export function applyGroupedHaving(
  state: PredicateContext['state'],
  grouped: SqlScope,
  having: Having | null
): SqlScope {
  if (having == null) return grouped;
  const scope = { ...sourceNameScope(state, grouped), aggregateOrdinals: having.aggregateOrdinals };
  return filterSourceRows(state, grouped, sourcePredicate(state, scope, having.predicate));
}
