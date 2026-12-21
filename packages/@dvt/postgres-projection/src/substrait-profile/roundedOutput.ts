/** A required scale witness fixes the exact type of a nullable PostgreSQL numeric result. */
import {
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
function scaleOf(type: Type | undefined, nullability: Type_Nullability): number | undefined {
  if (type?.kind.case !== 'decimal') return undefined;
  const value = type.kind.value;
  if (value.precision !== 38) return undefined;
  if (value.typeVariationReference !== 0) return undefined;
  if (value.nullability !== nullability) return undefined;
  return value.scale;
}
export function roundedScale(input: Type, result: Type | undefined): number | undefined {
  const scale = scaleOf(input, Type_Nullability.REQUIRED);
  if (scale === undefined) return;
  if (![Number.isInteger(scale), scale >= 0, scale <= 38].every(Boolean)) return;
  return scale === scaleOf(result, Type_Nullability.NULLABLE) ? scale : undefined;
}
