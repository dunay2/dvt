/** Shared reads and candidate construction for catalogue contract tests. */
import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  buildDvtSubstraitStandardCapabilityId,
  type DvtSubstraitCapabilityCategory,
  type DvtSubstraitStandardCapabilityV1,
  type DvtSubstraitStandardSemanticIdentityV1,
} from '../src/substrait.js';
export const EVIDENCE = ['dvt:#2640'];
export const findCapability = (
  entryId: string
): (typeof DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries)[number] | undefined =>
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.find((entry) => entry.entryId === entryId);
export function standardEntry(
  category: DvtSubstraitCapabilityCategory,
  identity: DvtSubstraitStandardSemanticIdentityV1
): DvtSubstraitStandardCapabilityV1 {
  return {
    kind: 'standard',
    entryId: buildDvtSubstraitStandardCapabilityId(category, identity),
    category,
    identity,
    profileStatus: 'candidate-standard',
    evidenceRefs: EVIDENCE,
  };
}
