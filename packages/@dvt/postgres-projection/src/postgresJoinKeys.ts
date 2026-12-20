/** Identify the two physical keys admitted for a direct, measurable equality JOIN. */
import type {
  Rel,
  ReadRel,
  JoinRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';

import {
  inspectJoinConditionChain,
  type InspectedJoinCondition,
} from './substraitJoinConditionInspection.js';
import { hasCommonMetadata, readTableName } from './substraitJoinIdentity.js';
import { isSupportedJoinType, dvtSubstraitJoinRetainedSide } from './substraitJoinReadModel.js';

export type PostgresJoinKey = Readonly<{ schema: string; table: string; column: string }>;
export type PostgresJoinKeys = readonly [PostgresJoinKey, PostgresJoinKey];
function joinKey(read: ReadRel, ordinal: number): PostgresJoinKey | null {
  const name = readTableName(read);
  const column = read.baseSchema?.names[ordinal];
  return name && column ? { ...name, column } : null;
}

function equalityOrdinals(
  keys: readonly InspectedJoinCondition[] | null
): readonly [number, number] | null {
  if (keys?.length !== 1) return null;
  const [key] = keys;
  if (key?.kind === 'group' || key?.operator !== 'equal') return null;
  const { left, right } = key;
  if (left.kind !== 'field' || right.kind !== 'field') return null;
  return [Math.min(left.ordinal, right.ordinal), Math.max(left.ordinal, right.ordinal)];
}

function plainJoinPolicy({ type, postJoinFilter, advancedExtension, common }: JoinRel): boolean {
  if (hasCommonMetadata(common)) return false;
  if (postJoinFilter || advancedExtension) return false;
  return isSupportedJoinType(type) && dvtSubstraitJoinRetainedSide(type) === 'both';
}

function plainJoin(rel: Rel): JoinRel | null {
  const input = joinInput(rel)?.relType;
  if (input?.case !== 'join') return null;
  return plainJoinPolicy(input.value) ? input.value : null;
}

function readPair({ left, right }: JoinRel): readonly [ReadRel, ReadRel] | null {
  if (left?.relType.case !== 'read') return null;
  if (right?.relType.case !== 'read') return null;
  return [left.relType.value, right.relType.value];
}

function resolveKeys(
  [left, right]: readonly [ReadRel, ReadRel],
  ordinals: readonly [number, number]
): PostgresJoinKeys | null {
  const width = left.baseSchema?.names.length;
  if (width === undefined) return null;
  const a = joinKey(left, ordinals[0]);
  const b = joinKey(right, ordinals[1] - width);
  return a && b ? [a, b] : null;
}

export function readKeys(plan: Plan, rel: Rel): PostgresJoinKeys | null {
  const join = plainJoin(rel);
  if (!join) return null;
  const reads = readPair(join);
  if (!reads) return null;
  const ordinals = equalityOrdinals(inspectJoinConditionChain(plan, join.expression));
  return ordinals ? resolveKeys(reads, ordinals) : null;
}

function joinInput(rel: Rel): Rel | undefined {
  const input = rel.relType;
  if (input.case !== 'sort') return rel;
  if (hasCommonMetadata(input.value.common) || input.value.advancedExtension) return undefined;
  return input.value.input;
}
