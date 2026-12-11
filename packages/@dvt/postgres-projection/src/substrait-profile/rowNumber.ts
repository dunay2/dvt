import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';

import { unsupportedProfile } from './inspection.js';
import {
  inspectI64Result,
  inspectDefaultWindowFrame,
  inspectUnparameterizedInvocation,
  type FunctionProfile,
} from './invocation.js';

export const rowNumberProfile = {
  kind: 'substrait.Expression.WindowFunction',
  category: 'window-function',
  identity: { urn: 'extension:io.substrait:functions_arithmetic', name: 'row_number' },
  inspect(fn) {
    if (fn.$typeName !== 'substrait.Expression.WindowFunction')
      return unsupportedProfile('unsupported-function-kind');
    const invocation = inspectUnparameterizedInvocation(fn);
    if (!invocation.ok) return invocation;
    const frame = inspectDefaultWindowFrame(fn);
    return frame.ok ? inspectI64Result(fn, Type_Nullability.NULLABLE) : frame;
  },
} satisfies FunctionProfile;

export const rankingWindowProfiles: readonly FunctionProfile[] = ['rank', 'dense_rank'].map(
  (name) => ({ ...rowNumberProfile, identity: { ...rowNumberProfile.identity, name } })
);
