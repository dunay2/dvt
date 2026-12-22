/** Semantic Filter capabilities, independent of the eventual execution target. */
import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  buildDvtSubstraitStandardCapabilityId,
} from '@dvt/contracts';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { canvasFilterComparison } from './canvasFilterComparison';

const supported = new Set(
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries
    .filter((entry) => entry.profileStatus === 'supported-profile')
    .map((entry) => entry.entryId)
);
const filterId = buildDvtSubstraitStandardCapabilityId('relation', {
  sourceKind: 'core',
  message: 'substrait.FilterRel',
});
const literalTypes = new Set(['string', 'i32', 'i64', 'decimal']);
export function canFilterField(type: Type | undefined) {
  const kind = type?.kind;
  if (!kind?.case || !literalTypes.has(kind.case)) return false;
  return 'typeVariationReference' in kind.value && kind.value.typeVariationReference === 0;
}

export function resolveDvtSubstraitFilterCapabilities(args: Readonly<{ dataType: string }>) {
  return supported.has(filterId) && literalTypes.has(args.dataType)
    ? canvasFilterComparison.capabilities
        .filter((entry) => supported.has(entry.capabilityId))
        .map((entry) => ({ capabilityId: entry.capabilityId, name: entry.operator }))
    : [];
}

/** The projected controls and the retained chain must admit the same typed predicate. */
export function inspectFilterPredicate(
  plan: Parameters<typeof canvasFilterComparison.inspect>[0],
  condition: Parameters<typeof canvasFilterComparison.inspect>[1],
  fields: readonly { type: Type }[]
) {
  const predicate = canvasFilterComparison.inspect(plan, condition);
  if (!predicate) return null;
  const type = fields[predicate.sourceOrdinal]?.type;
  if (!canFilterField(type) || type?.kind.case !== predicate.dataType) return null;
  if (type.kind.case === 'decimal') {
    const { precision, scale } = type.kind.value;
    if (precision !== predicate.precision || scale !== predicate.scale) return null;
  }
  const capabilities = resolveDvtSubstraitFilterCapabilities({ dataType: predicate.dataType });
  return capabilities.some((item) => item.capabilityId === predicate.capabilityId)
    ? predicate
    : null;
}
