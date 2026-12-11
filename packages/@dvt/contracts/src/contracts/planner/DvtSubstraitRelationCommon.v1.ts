/**
 * Owned concern: read the common metadata of a concrete Substrait relation.
 * @baseline ADR-0064: Substrait semantic reference and bounded logical profile.
 * @decision Read common metadata from the concrete relation in the pinned schema.
 * @consequence Relations without common metadata yield undefined.
 * @version 1.0.0
 */
import type { Rel, RelCommon } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

export function readDvtSubstraitRelationCommon(rel: Rel | undefined): RelCommon | undefined {
  const value = rel?.relType.value;
  return typeof value === 'object' && 'common' in value ? value.common : undefined;
}
