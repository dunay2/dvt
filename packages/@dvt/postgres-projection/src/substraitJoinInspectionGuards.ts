/** Owns structural and identity guards for the admitted JOIN tree. */
import type { JoinRel, Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { isSchemaTypeNullable } from '@dvt/substrait-analysis';

import { postgresComparableType } from './relationalSql/scalarArguments.js';
import {
  inspectJoinConditionChain,
  type InspectedJoinCondition,
} from './substraitJoinConditionInspection.js';
import { hasCommonMetadata, readTableName } from './substraitJoinIdentity.js';
import type { DvtSubstraitJoinDataType, DvtSubstraitJoinType } from './substraitJoinReadModel.js';
import { isSupportedJoinType } from './substraitJoinReadModel.js';

export { postgresComparableType as joinDataType };
export {
  ZERO_SHA256,
  hasSameConnectionRef,
  hasCurrentJoinSemanticHash,
  hasPinnedPlanVersion,
  hasUniqueJoinSidecarIdentity,
} from './substraitJoinIdentity.js';

export function joinFieldType(
  type: Type
): Readonly<{ dataType: DvtSubstraitJoinDataType; nullable: boolean }> | null {
  const dataType = postgresComparableType(type);
  return dataType == null ? null : { dataType, nullable: isSchemaTypeNullable(type) };
}

export function namedTableIdentity(rel: Rel): { schema: string; table: string } | null {
  return rel.relType.case === 'read' ? readTableName(rel.relType.value) : null;
}

function joinEmission(join: JoinRel, anchor: number): readonly number[] | null {
  const common = join.common;
  if (common?.relAnchor !== anchor) return null;
  if (common.emitKind.case !== 'emit' || hasCommonMetadata(common)) return null;
  if (join.advancedExtension != null || join.postJoinFilter != null) return null;
  return common.emitKind.value.outputMapping;
}

export function inspectNInputJoinNode(
  plan: Plan,
  rel: Rel,
  relAnchor: number
): Readonly<{
  joinType: DvtSubstraitJoinType;
  conditions: readonly InspectedJoinCondition[];
  outputMapping: readonly number[];
}> | null {
  if (rel.relType.case !== 'join') return null;
  const join = rel.relType.value;
  if (!isSupportedJoinType(join.type)) return null;
  if (![join.left, join.right].every((input) => input != null)) return null;
  const outputMapping = joinEmission(join, relAnchor);
  if (outputMapping == null) return null;
  const conditions = inspectJoinConditionChain(plan, join.expression);
  if (!conditions?.length) return null;
  return { joinType: join.type, conditions, outputMapping };
}

function leftDeepJoinInputs({ left, right }: JoinRel): { left: Rel; right: Rel } | null {
  if (left == null || right?.relType.case !== 'read') return null;
  return { left, right };
}

export function flattenNInputJoinTree(
  rel: Rel
): Readonly<{ reads: readonly Rel[]; joins: readonly Rel[] }> | null {
  const reads: Rel[] = [];
  const joins: Rel[] = [];
  let node = rel;
  while (node.relType.case === 'join') {
    const inputs = leftDeepJoinInputs(node.relType.value);
    if (inputs == null) return null;
    reads.push(inputs.right);
    joins.push(node);
    node = inputs.left;
  }
  if (node.relType.case !== 'read') return null;
  reads.push(node);
  return { reads: reads.reverse(), joins: joins.reverse() };
}
