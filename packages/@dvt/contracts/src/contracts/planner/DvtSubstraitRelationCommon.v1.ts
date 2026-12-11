/** Read the common metadata of a concrete Substrait relation. */
import type { Rel, RelCommon } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

export function readDvtSubstraitRelationCommon(rel: Rel | undefined): RelCommon | undefined {
  const value = rel?.relType.value;
  return typeof value === 'object' && 'common' in value ? value.common : undefined;
}
