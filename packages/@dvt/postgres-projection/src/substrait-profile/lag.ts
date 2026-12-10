/** Admit the one-argument standard LAG with the operand's type and nullable output. */
import { unsupportedProfile } from './inspection.js';
import {
  inspectDefaultWindowFrame,
  inspectValueInvocation,
  type FunctionProfile,
} from './invocation.js';

export const lagProfile = {
  kind: 'substrait.Expression.WindowFunction',
  category: 'window-function',
  identity: { urn: 'extension:io.substrait:functions_arithmetic', name: 'lag' },
  inspect(fn) {
    if (fn.$typeName !== 'substrait.Expression.WindowFunction')
      return unsupportedProfile('unsupported-function-kind');
    const invocation = inspectValueInvocation(fn, 1);
    if (!invocation.ok) return invocation;
    return inspectDefaultWindowFrame(fn);
  },
} satisfies FunctionProfile;
