/** Validate the value, guards and type arguments of a bounded scaled ratio in a retained plan. */
import type {
  Expression,
  Expression_ScalarFunction,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { DVT_SUBSTRAIT_ROUNDED_SHARE_V1 as share } from '@dvt/contracts';

import { decimalSumProfile, isDecimalSumResult } from './decimalSum.js';
import { resolveFunctionReference, type FunctionIdentity } from './functionReference.js';
import { roundedScale } from './roundedOutput.js';

export const roundedShareIdentity = { urn: share.identity.urn, name: share.invocation.signature };
export function isRoundedShare({ urn, name }: FunctionIdentity): boolean {
  return urn === roundedShareIdentity.urn && name === roundedShareIdentity.name;
}
export function acceptsSubtotal(type: Type | undefined): boolean {
  if (type?.kind.case !== 'decimal') return false;
  const { precision, scale, typeVariationReference } = type.kind.value;
  return precision === 38 && scale === 0 && typeVariationReference === 0;
}

function argument(fn: Expression_ScalarFunction, index: number): Expression['rexType'] | undefined {
  const arg = fn.arguments[index]?.argType;
  return arg?.case === 'value' ? arg.value.rexType : undefined;
}
function isDecimalZero(value: Expression['rexType'] | undefined): boolean {
  if (value?.case !== 'cast' || !acceptsSubtotal(value.value.type)) return false;
  const input = value.value.input?.rexType;
  if (input?.case !== 'literal') return false;
  const literal = input.value.literalType;
  return literal.case === 'i32' && literal.value === 0;
}

function matches(plan: Plan, reference: number, identity: FunctionIdentity): boolean {
  const result = resolveFunctionReference(plan, reference);
  return result.ok && result.value.urn === identity.urn && result.value.name === identity.name;
}
const nullIf = { urn: 'extension:io.substrait:functions_comparison', name: 'nullif:any1_any1' };
export function isShareDivisor(plan: Plan, value: Expression['rexType'] | undefined): boolean {
  if (value?.case !== 'scalarFunction') return false;
  const fn = value.value;
  const total = argument(fn, 0);
  if (total?.case !== 'windowFunction') return false;
  return [
    matches(plan, fn.functionReference, nullIf),
    matches(plan, total.value.functionReference, decimalSumProfile.identity),
    isDecimalSumResult(total.value.outputType),
    acceptsSubtotal(total.value.outputType),
    isDecimalZero(argument(fn, 1)),
  ].every(Boolean);
}
function isFactor(factor: Expression['rexType'] | undefined): boolean {
  if (factor?.case !== 'literal' || factor.value.nullable) return false;
  const literal = factor.value.literalType;
  return literal.case === 'decimal' && literal.value.scale > 0;
}

export function roundedShareScale(
  plan: Plan,
  fn: Expression_ScalarFunction,
  types: readonly Type[]
): number | undefined {
  const witness = fn.arguments[3]?.argType;
  if (witness?.case !== 'type') return;
  const accepted = [
    fn.arguments.length === share.invocation.minimumArgumentCount,
    fn.options.length === 0,
    isFactor(argument(fn, 0)),
    argument(fn, 1)?.case === 'selection',
    acceptsSubtotal(types[1]),
    isShareDivisor(plan, argument(fn, 2)),
  ];
  return accepted.every(Boolean) ? roundedScale(witness.value, fn.outputType) : undefined;
}
