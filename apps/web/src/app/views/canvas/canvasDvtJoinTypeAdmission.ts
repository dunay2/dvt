/** Owned concern: bind physical Canvas metadata to existing canonical JOIN operand types. */
import {
  postgresEqualityComparisonKey,
  resolvePostgresFieldType,
  type DvtSubstraitJoinDataType,
} from '@dvt/postgres-projection';
import { haveComparableTypes } from './canvasComparableTypes';
export { resolvePostgresInputDataType as resolveCanvasDvtJoinDataType } from '@dvt/postgres-projection';

import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

type JoinField = Readonly<{
  joinDataType: DvtSubstraitJoinDataType | null;
  dataType?: string;
  type?: Type;
}>;
function comparableType(field: JoinField) {
  if (field.joinDataType == null) return null;
  return postgresEqualityComparisonKey(
    field.type ?? resolvePostgresFieldType(field.dataType ?? field.joinDataType, true)
  );
}

export function hasCompatibleCanvasDvtJoinFields(
  left: readonly JoinField[],
  right: readonly JoinField[]
): boolean {
  return haveComparableTypes(left.map(comparableType), right.map(comparableType));
}

function comparableJoinName(name: string): string {
  return name.toLowerCase().replace(/[\s_-]+/gu, '');
}

function identifierBase(name: string): string {
  const comparable = comparableJoinName(name);
  if (comparable === 'id') return comparable;
  return comparable.replace(/^id|id$/u, '');
}

type NamedJoinField = JoinField & Readonly<{ name: string }>;

function joinMatchKey(field: NamedJoinField, nameKey: (name: string) => string) {
  const type = comparableType(field);
  return type == null ? null : JSON.stringify([type, nameKey(field.name)]);
}

function findJoinFieldPair<Left extends NamedJoinField, Right extends NamedJoinField>(
  left: readonly Left[],
  right: readonly Right[],
  key: (name: string) => string
): Readonly<{ left: Left; right: Right }> | 'ambiguous' | null {
  const indexed = new Map<string, Right | null>();
  for (const field of right) {
    const identity = joinMatchKey(field, key);
    if (identity != null) indexed.set(identity, indexed.has(identity) ? null : field);
  }
  let pair: { left: Left; right: Right } | null = null;
  for (const leftField of left) {
    const identity = joinMatchKey(leftField, key);
    if (identity == null) continue;
    const rightField = indexed.get(identity);
    if (rightField === undefined) continue;
    if (rightField === null || pair != null) return 'ambiguous';
    pair = { left: leftField, right: rightField };
  }
  return pair;
}

/** Propose an editable pair using compatible types and unqualified field names. */
export function resolveCanvasDvtJoinFieldPair<
  Left extends NamedJoinField,
  Right extends NamedJoinField,
>(left: readonly Left[], right: readonly Right[]): Readonly<{ left: Left; right: Right }> | null {
  const match =
    findJoinFieldPair(left, right, (name) => name) ??
    findJoinFieldPair(left, right, comparableJoinName) ??
    findJoinFieldPair(left, right, identifierBase);
  return match === 'ambiguous' ? null : match;
}
