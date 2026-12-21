/** Validate the bounded PostgreSQL combination of ROUND, AVG(bigint) and a ROWS frame. */
import {
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { DVT_SUBSTRAIT_ROUNDED_AVERAGE_V1 as average } from '@dvt/contracts';

import { unsupportedProfile } from './inspection.js';
import { inspectInvocationMode, type FunctionProfile } from './invocation.js';
import { readRowsFrame } from './windowFrame.js';

export function isRoundedAverageScale(scale: number): boolean {
  return Number.isInteger(scale) && scale >= 0 && scale <= 19;
}

export function acceptsAverageInput(type: Type): boolean {
  return (
    type.kind.case === 'i64' &&
    type.kind.value.typeVariationReference === 0 &&
    (type.kind.value.nullability === Type_Nullability.NULLABLE ||
      type.kind.value.nullability === Type_Nullability.REQUIRED)
  );
}

function scaleOf(type: Type | undefined, nullability: Type_Nullability): number | undefined {
  if (type?.kind.case !== 'decimal') return undefined;
  const value = type.kind.value;
  if (
    value.precision !== 38 ||
    value.typeVariationReference !== 0 ||
    value.nullability !== nullability
  )
    return undefined;
  return value.scale;
}
function consistentTypes(input: Type, result: Type | undefined): boolean {
  const scale = scaleOf(input, Type_Nullability.REQUIRED);
  return (
    scale != null &&
    isRoundedAverageScale(scale) &&
    scale === scaleOf(result, Type_Nullability.NULLABLE)
  );
}

export const roundedAverageProfile = {
  kind: 'substrait.Expression.WindowFunction',
  category: average.category,
  identity: { urn: average.identity.urn, name: average.invocation.signature },
  inspect(fn) {
    if (fn.$typeName !== 'substrait.Expression.WindowFunction')
      return unsupportedProfile('unsupported-function-kind');
    if (readRowsFrame(fn) === undefined) return unsupportedProfile('unsupported-window-frame');
    const [field, precision] = fn.arguments.map((a) => a.argType);
    if (
      fn.arguments.length !== 2 ||
      field?.case !== 'value' ||
      field.value.rexType.case !== 'selection' ||
      precision?.case !== 'type'
    )
      return unsupportedProfile('unsupported-function-arguments');
    if (!consistentTypes(precision.value, fn.outputType))
      return unsupportedProfile('unsupported-function-result');
    return inspectInvocationMode(fn);
  },
} satisfies FunctionProfile;
