/** Resolve admitted scalar catalog entries against the PostgreSQL argument profile. */
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  type DvtSubstraitFunctionInvocationV1,
} from '@dvt/contracts';

import {
  resolvePostgresSourceDataType,
  sourceFieldType,
  TIMESTAMPTZ_DATA_TYPES,
  normalizeProjectionDataType,
} from './postgresInputType.js';
import { scalarBindings, scalarResultType } from './relationalSql/scalarBindings.js';
import {
  admitsProposedArgumentCount,
  admitsCompleteArgumentCount,
} from './substrait-profile/arity.js';
import {
  bindingRange,
  resolveColumnBinding,
  type ScalarEntry,
} from './substrait-profile/columnBinding.js';
import { utcYearColumn } from './substrait-profile/utcYearColumn.js';
export {
  admitsProposedArgumentCount,
  admitsCompleteArgumentCount,
  invocationArgumentRange,
} from './substrait-profile/arity.js';
export {
  STRING_DATA_TYPES,
  TIMESTAMPTZ_DATA_TYPES,
  normalizeProjectionDataType,
} from './postgresInputType.js';

export type DvtSubstraitColumnFunction = Readonly<{
  capabilityId: string;
  name: string;
  category: 'text' | 'date-time' | 'numeric' | 'boolean';
  signature: string;
  outputType: Type;
  invocation?: DvtSubstraitFunctionInvocationV1;
  minimumArgumentCount: number;
  maximumArgumentCount?: number;
  expressionTemplate?: string;
}>;

type CatalogEntry = (typeof DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries)[number];
type Resolution = 'proposal' | 'complete';
const categoryByType = new Map<string, DvtSubstraitColumnFunction['category']>([
  ['bool', 'boolean'],
  ['string', 'text'],
  ['precisionTimestampTz', 'date-time'],
]);

function supportedScalar(entry: CatalogEntry): entry is ScalarEntry {
  return (
    entry.kind === 'standard' &&
    entry.category === 'scalar-function' &&
    entry.profileStatus === 'supported-profile'
  );
}

function scalarColumn(
  entry: ScalarEntry,
  operands: readonly Type[],
  mode: Resolution
): DvtSubstraitColumnFunction | null {
  const resolved = resolveColumnBinding(entry, operands, scalarBindings);
  if (resolved == null) return null;
  const { name, binding, invocation } = resolved;
  const range = bindingRange(binding);
  const admits = mode === 'proposal' ? admitsProposedArgumentCount : admitsCompleteArgumentCount;
  if (!admits(range, operands.length)) return null;
  const outputType = scalarResultType(binding, operands);
  return {
    capabilityId: entry.entryId,
    name,
    signature: invocation?.signature ?? binding.signature,
    outputType,
    category: categoryByType.get(outputType.kind.case ?? '') ?? 'numeric',
    ...(invocation == null ? {} : { invocation }),
    ...range,
  } satisfies DvtSubstraitColumnFunction;
}

function postgresUtcYearColumn(
  entry: ScalarEntry,
  operands: readonly Type[]
): DvtSubstraitColumnFunction | null {
  const invocation = utcYearColumn(entry);
  if (invocation == null) return null;
  return {
    capabilityId: entry.entryId,
    name: 'extract year (UTC)',
    category: 'date-time',
    signature: invocation.signature,
    outputType: scalarResultType(scalarBindings['extract']!, operands),
    minimumArgumentCount: 1,
    maximumArgumentCount: 1,
    expressionTemplate: "EXTRACT(YEAR FROM {column} AT TIME ZONE 'UTC')",
  };
}

export function resolveDvtSubstraitColumnFunctions(args: {
  dataType?: string;
  dataTypes?: readonly string[];
  provider: string;
  resolution?: Resolution;
}): readonly DvtSubstraitColumnFunction[] {
  if (args.provider !== 'postgres') return [];
  const labels = args.dataTypes ?? (args.dataType == null ? [] : [args.dataType]);
  const kinds = labels.map(resolvePostgresSourceDataType);
  if (kinds.length === 0 || !kinds.every((kind) => kind != null)) return [];
  const operands = kinds.map((kind) => sourceFieldType(kind, true));
  const allowUtcYear =
    labels.length === 1 && TIMESTAMPTZ_DATA_TYPES.has(normalizeProjectionDataType(labels[0]));
  const mode = args.resolution ?? 'complete';
  return DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries
    .filter(supportedScalar)
    .map(
      (entry) =>
        (allowUtcYear ? postgresUtcYearColumn(entry, operands) : null) ??
        scalarColumn(entry, operands, mode)
    )
    .filter((entry) => entry != null);
}
