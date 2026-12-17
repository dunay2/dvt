/** Canonical SUM invocation grammar shared by authoring and target admission. */
import {
  AggregationPhase,
  AggregateFunction_AggregationInvocation,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import { unsupportedProfile } from './inspection.js';
import type { FunctionProfile, ProfileFunction } from './invocation.js';
import { arithmeticSumUrn, numericSumType, sumCapability } from './sumCapabilities.js';
export { sumOverload } from './sumCapabilities.js';

function hasOverflowError(fn: ProfileFunction): boolean {
  const option = fn.options[0];
  return [
    fn.options.length === 1,
    option?.name === 'overflow',
    option?.preference.length === 1,
    option?.preference[0] === 'ERROR',
  ].every(Boolean);
}

export function isAggregateSumInvocation(fn: ProfileFunction): boolean {
  return (
    fn.$typeName === 'substrait.AggregateFunction' && fn.sorts.length === 0 && isSumInvocation(fn)
  );
}

export function isSumInvocation(fn: ProfileFunction): boolean {
  return [
    fn.arguments.length === 1,
    fn.arguments[0]?.argType.case === 'value',
    fn.phase === AggregationPhase.INITIAL_TO_RESULT,
    fn.invocation === AggregateFunction_AggregationInvocation.ALL,
    hasOverflowError(fn),
  ].every(Boolean);
}

function isNumericSumResult(type: Type | undefined, expected: string): boolean {
  const kind = numericSumType(type);
  if (kind == null) return false;
  return [
    kind.case === expected,
    kind.value.nullability === Type_Nullability.NULLABLE,
    kind.value.typeVariationReference === 0,
  ].every(Boolean);
}

const arithmeticOverloads = sumCapability(arithmeticSumUrn)?.overloads ?? [];
export const sumProfiles: readonly FunctionProfile[] = arithmeticOverloads.map(
  ({ signature, outputType }) => ({
    kind: 'substrait.AggregateFunction',
    category: 'aggregate-function',
    identity: { urn: arithmeticSumUrn, name: signature },
    inspect(fn) {
      if (!isAggregateSumInvocation(fn) || !isNumericSumResult(fn.outputType, outputType))
        return unsupportedProfile('unsupported-sum-invocation');
      return { ok: true };
    },
  })
);
