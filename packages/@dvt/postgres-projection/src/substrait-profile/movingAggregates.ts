/** Fixed ROWS frames use the standard aggregate identities with WindowFunction invocations. */
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import { countProfile } from './count.js';
import { decimalSumProfile, isDecimalSumResult } from './decimalSum.js';
import { unsupportedProfile } from './inspection.js';
import {
  inspectI64Result,
  inspectUnparameterizedInvocation,
  type FunctionProfile,
} from './invocation.js';
import { isSumInvocation } from './sum.js';
import { readFixedRowsFrame } from './windowFrame.js';

export const movingCountProfile = {
  ...countProfile,
  kind: 'substrait.Expression.WindowFunction',
  inspect(fn) {
    if (fn.$typeName !== 'substrait.Expression.WindowFunction')
      return unsupportedProfile('unsupported-function-kind');
    if (readFixedRowsFrame(fn) === undefined) return unsupportedProfile('unsupported-window-frame');
    const invocation = inspectUnparameterizedInvocation(fn);
    return invocation.ok ? inspectI64Result(fn, Type_Nullability.REQUIRED) : invocation;
  },
} satisfies FunctionProfile;

export const movingDecimalSumProfile = {
  ...decimalSumProfile,
  kind: 'substrait.Expression.WindowFunction',
  inspect(fn) {
    if (fn.$typeName !== 'substrait.Expression.WindowFunction')
      return unsupportedProfile('unsupported-function-kind');
    if (readFixedRowsFrame(fn) === undefined) return unsupportedProfile('unsupported-window-frame');
    if (!isSumInvocation(fn) || !isDecimalSumResult(fn.outputType))
      return unsupportedProfile('unsupported-sum-invocation');
    return { ok: true };
  },
} satisfies FunctionProfile;
