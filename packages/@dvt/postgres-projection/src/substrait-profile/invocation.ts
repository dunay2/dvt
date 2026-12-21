import {
  AggregateFunction_AggregationInvocation,
  AggregationPhase,
  Expression_WindowFunction_BoundsType,
  type AggregateFunction,
  type Expression_WindowFunction,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import type { FunctionIdentity } from './functionReference.js';
import { unsupportedProfile, type ProfileCheck } from './inspection.js';

export type ProfileFunction = AggregateFunction | Expression_WindowFunction;
export type FunctionProfile = Readonly<{
  kind: ProfileFunction['$typeName'];
  category: 'aggregate-function' | 'window-function';
  identity: FunctionIdentity;
  inspect: (fn: ProfileFunction) => ProfileCheck;
}>;

/** Common invocation constraints; each capability owns its result and frame constraints. */
export function inspectUnparameterizedInvocation(fn: ProfileFunction): ProfileCheck {
  return inspectValueInvocation(fn, 0);
}

export function inspectValueInvocation(
  fn: ProfileFunction,
  argumentCount: number,
  expectedInvocation = AggregateFunction_AggregationInvocation.ALL
): ProfileCheck {
  if (
    fn.arguments.length !== argumentCount ||
    fn.arguments.some(({ argType }) => argType.case !== 'value')
  )
    return unsupportedProfile('unsupported-function-arguments');
  return inspectInvocationMode(fn, expectedInvocation);
}

export function inspectInvocationMode(
  fn: ProfileFunction,
  expectedInvocation = AggregateFunction_AggregationInvocation.ALL
): ProfileCheck {
  if (fn.options.length !== 0) return unsupportedProfile('unsupported-function-options');
  if (fn.phase !== AggregationPhase.INITIAL_TO_RESULT)
    return unsupportedProfile('unsupported-aggregation-phase');
  if (fn.invocation !== expectedInvocation)
    return unsupportedProfile('unsupported-aggregation-invocation');
  return { ok: true };
}

export function inspectDefaultWindowFrame(fn: Expression_WindowFunction): ProfileCheck {
  if (fn.boundsType !== Expression_WindowFunction_BoundsType.RANGE)
    return unsupportedProfile('unsupported-window-frame');
  if (fn.lowerBound != null || fn.upperBound?.kind.case !== 'currentRow')
    return unsupportedProfile('unsupported-window-frame');
  return { ok: true };
}

export function inspectI64Result(fn: ProfileFunction, nullability: Type_Nullability): ProfileCheck {
  const type = fn.outputType?.kind;
  return type?.case === 'i64' &&
    type.value.nullability === nullability &&
    type.value.typeVariationReference === 0
    ? { ok: true }
    : unsupportedProfile('unsupported-function-result');
}
