/** Admit the bounded decimal SUM used by PostgreSQL's bigint source semantics. */
import {
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import type { DvtSubstraitFunctionInvocationV1 } from '@dvt/contracts';

import { unsupportedProfile } from './inspection.js';
import type { FunctionProfile } from './invocation.js';
import { isAggregateSumInvocation } from './sum.js';
import { sumCapability } from './sumCapabilities.js';

const urn = 'extension:io.substrait:functions_arithmetic_decimal';

export function decimalSumInvocation(): DvtSubstraitFunctionInvocationV1 | undefined {
  return sumCapability(urn)?.invocation;
}

export function isDecimalSumResult(type: Type | undefined): boolean {
  const kind = type?.kind;
  if (kind?.case !== 'decimal') return false;
  const { precision, scale, nullability, typeVariationReference } = kind.value;
  return [
    precision === 38,
    scale >= 0,
    scale <= precision,
    nullability === Type_Nullability.NULLABLE,
    typeVariationReference === 0,
  ].every(Boolean);
}

export const decimalSumProfile = {
  kind: 'substrait.AggregateFunction',
  category: 'aggregate-function',
  identity: { urn, name: 'sum:dec' },
  inspect(fn) {
    if (!isAggregateSumInvocation(fn) || !isDecimalSumResult(fn.outputType))
      return unsupportedProfile('unsupported-sum-invocation');
    return { ok: true };
  },
} satisfies FunctionProfile;
