/** Semantic Filter capabilities, independent of the eventual execution target. */
import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  buildDvtSubstraitStandardCapabilityId,
} from '@dvt/contracts';
import { dvtSubstraitTextComparison } from './canvasDvtSubstraitTextComparison';

const supported = new Set(
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries
    .filter((entry) => entry.profileStatus === 'supported-profile')
    .map((entry) => entry.entryId)
);
const filterId = buildDvtSubstraitStandardCapabilityId('relation', {
  sourceKind: 'core',
  message: 'substrait.FilterRel',
});
const textTypes = new Set(['text', 'string', 'varchar', 'character varying', 'char']);
export function canFilterField(kind?: string): kind is 'string' | 'i32' | 'i64' {
  return kind === 'string' || kind === 'i32' || kind === 'i64';
}
export function resolveDvtSubstraitFilterCapabilities(args: Readonly<{ dataType: string }>) {
  return supported.has(filterId) &&
    (canFilterField(args.dataType) || textTypes.has(args.dataType.trim().toLowerCase()))
    ? dvtSubstraitTextComparison.capabilities
        .filter((entry) => supported.has(entry.capabilityId))
        .map((entry) => ({ capabilityId: entry.capabilityId, name: entry.operator }))
    : [];
}

/** The projected controls and the retained chain must admit the same typed predicate. */
export function inspectFilterPredicate(
  plan: Parameters<typeof dvtSubstraitTextComparison.inspect>[0],
  condition: Parameters<typeof dvtSubstraitTextComparison.inspect>[1],
  fields: readonly { type: { kind: { case: string | undefined } } }[]
) {
  const predicate = dvtSubstraitTextComparison.inspect(plan, condition, true);
  if (!predicate) return null;
  const dataType = fields[predicate.sourceOrdinal]?.type.kind.case;
  if (dataType !== predicate.dataType) return null;
  const capabilities = resolveDvtSubstraitFilterCapabilities({ dataType });
  return capabilities.some((item) => item.capabilityId === predicate.capabilityId)
    ? predicate
    : null;
}
