/** Resolve the declared numeric SUM overloads from the shared Substrait catalogue. */
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  type DvtSubstraitFunctionInvocationV1,
  type DvtSubstraitStandardCapabilityV1,
} from '@dvt/contracts';

export const arithmeticSumUrn = 'extension:io.substrait:functions_arithmetic';

export function sumCapability(urn: string): DvtSubstraitStandardCapabilityV1 | undefined {
  return DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries.find(
    (item): item is DvtSubstraitStandardCapabilityV1 => {
      if (item.kind !== 'standard' || item.identity.sourceKind !== 'simple-extension') return false;
      return [
        item.category === 'aggregate-function',
        item.profileStatus === 'supported-profile',
        item.identity.urn === urn,
        item.identity.name === 'sum',
      ].every(Boolean);
    }
  );
}

export function numericSumType(
  type: Type | undefined
): Extract<Type['kind'], { case: 'i32' | 'i64' | 'fp64' }> | undefined {
  const kind = type?.kind;
  switch (kind?.case) {
    case 'i32':
    case 'i64':
    case 'fp64':
      return kind;
    default:
      return undefined;
  }
}

export function sumOverload(type: Type): DvtSubstraitFunctionInvocationV1 | undefined {
  const kind = numericSumType(type);
  if (kind == null) return undefined;
  if (kind.value.typeVariationReference !== 0) return undefined;
  return sumCapability(arithmeticSumUrn)?.overloads?.find(
    (item) => item.signature === `sum:${kind.case}`
  );
}
