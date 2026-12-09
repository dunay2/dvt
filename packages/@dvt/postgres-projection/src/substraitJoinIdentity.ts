/** Owns the connection, plan, sidecar, and table identities compared during JOIN inspection. */
import type {
  ReadRel,
  RelCommon,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanSchema, type Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { toBinary } from '@bufbuild/protobuf';
import { DVT_SUBSTRAIT_SPEC_VERSION, type ConnectedSourceRef } from '@dvt/contracts';
import { sha256Hex } from '@dvt/crypto';

import type { DvtSubstraitJoinDraft } from './substraitJoinReadModel.js';

export function hasCommonMetadata(common: RelCommon | undefined): boolean {
  return common?.hint != null || common?.advancedExtension != null;
}

function isPlainRead(read: ReadRel): boolean {
  if (hasCommonMetadata(read.common)) return false;
  const modifiers = [
    read.common?.emitKind.case,
    read.advancedExtension,
    read.filter,
    read.bestEffortFilter,
    read.projection,
  ];
  return modifiers.every((value) => value == null);
}

function isCanonicalName(value: string): boolean {
  return value.length !== 0 && value === value.trim();
}

function qualifiedTableName(names: readonly string[]): { schema: string; table: string } | null {
  if (names.length !== 2 || !names.every(isCanonicalName)) return null;
  return { schema: names[0]!, table: names[1]! };
}

export function readTableName(read: ReadRel): { schema: string; table: string } | null {
  if (!isPlainRead(read) || read.readType.case !== 'namedTable') return null;
  const table = read.readType.value;
  if (table.advancedExtension != null) return null;
  return qualifiedTableName(table.names);
}

export const ZERO_SHA256 = '0'.repeat(64);

export function hasSameConnectionRef(
  first: ConnectedSourceRef['connectionRef'],
  second: ConnectedSourceRef['connectionRef']
): boolean {
  return (
    first.schemaVersion === second.schemaVersion &&
    first.provider === second.provider &&
    first.connectionId === second.connectionId
  );
}

export function hasPinnedPlanVersion(plan: Plan): boolean {
  const version = plan.version;
  if (version == null) return false;
  return (
    [version.majorNumber, version.minorNumber, version.patchNumber].join('.') ===
    DVT_SUBSTRAIT_SPEC_VERSION
  );
}

export function hasUniqueJoinSidecarIdentity(draft: DvtSubstraitJoinDraft): boolean {
  return (
    new Set(draft.sidecar.relations.map((relation) => relation.relationId)).size ===
      draft.sidecar.relations.length &&
    new Set(draft.sidecar.relations.map((relation) => relation.relAnchor)).size ===
      draft.sidecar.relations.length &&
    new Set(draft.sidecar.fields.map((field) => field.fieldId)).size === draft.sidecar.fields.length
  );
}

export function hasCurrentJoinSemanticHash(draft: DvtSubstraitJoinDraft): boolean {
  const planSha256 = sha256Hex(toBinary(PlanSchema, draft.plan));
  return (
    draft.sidecar.semanticPlanSha256 === ZERO_SHA256 ||
    draft.sidecar.semanticPlanSha256 === planSha256
  );
}
