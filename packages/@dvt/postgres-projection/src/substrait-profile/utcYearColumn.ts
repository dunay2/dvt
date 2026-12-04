/** Identify the admitted UTC year invocation for column proposals. */
import type { DvtSubstraitFunctionInvocationV1 } from '@dvt/contracts';

import type { ScalarEntry } from './columnBinding.js';

function utcYearInvocation(
  invocation: DvtSubstraitFunctionInvocationV1 | undefined
): invocation is DvtSubstraitFunctionInvocationV1 {
  if (invocation?.signature !== 'extract:req_ptstz_str') return false;
  if (invocation.argumentTypes.join('_') !== 'req_ptstz_str') return false;
  if (invocation.minimumArgumentCount !== 3 || invocation.maximumArgumentCount !== 3) return false;
  return invocation.outputType === 'i64' && invocation.options.length === 0;
}

export function utcYearColumn(entry: ScalarEntry): DvtSubstraitFunctionInvocationV1 | null {
  const identity = entry.identity;
  if (identity.sourceKind !== 'simple-extension') return null;
  if (identity.urn !== 'extension:io.substrait:functions_datetime' || identity.name !== 'extract')
    return null;
  return utcYearInvocation(entry.invocation) ? entry.invocation : null;
}
