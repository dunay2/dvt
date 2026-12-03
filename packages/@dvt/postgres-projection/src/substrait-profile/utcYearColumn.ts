/** Adapt the admitted UTC year signature to the column editor's single operand. */
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import type { DvtSubstraitFunctionInvocationV1 } from '@dvt/contracts';

import { scalarBindings, scalarResultType } from '../relationalSql/scalarBindings.js';
import type { DvtSubstraitColumnFunction } from '../substraitColumnFunctionCatalog.js';

import type { ScalarEntry } from './columnBinding.js';

function utcYearInvocation(invocation: DvtSubstraitFunctionInvocationV1 | undefined): boolean {
  if (invocation?.signature !== 'extract:req_ptstz_str') return false;
  if (invocation.argumentTypes.join('_') !== 'req_ptstz_str') return false;
  if (invocation.minimumArgumentCount !== 3 || invocation.maximumArgumentCount !== 3) return false;
  return invocation.outputType === 'i64' && invocation.options.length === 0;
}

export function utcYearColumn(
  entry: ScalarEntry,
  operands: readonly Type[]
): DvtSubstraitColumnFunction | null {
  const identity = entry.identity;
  if (identity.sourceKind !== 'simple-extension') return null;
  if (identity.urn !== 'extension:io.substrait:functions_datetime' || identity.name !== 'extract')
    return null;
  if (!utcYearInvocation(entry.invocation)) return null;
  return {
    capabilityId: entry.entryId,
    name: 'extract year (UTC)',
    category: 'date-time',
    signature: entry.invocation!.signature,
    outputType: scalarResultType(scalarBindings['extract']!, operands),
    minimumArgumentCount: 1,
    maximumArgumentCount: 1,
    expressionTemplate: "EXTRACT(YEAR FROM {column} AT TIME ZONE 'UTC')",
  };
}
