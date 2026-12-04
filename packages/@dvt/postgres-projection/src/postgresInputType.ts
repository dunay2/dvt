/** One provider-type adapter for physical and externally published input fields. */
import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';

import type { DvtSubstraitJoinDataType } from './substraitJoinReadModel.js';

export const STRING_DATA_TYPES = new Set([
  'text',
  'string',
  'varchar',
  'character varying',
  'char',
  'character',
  'bpchar',
]);

export const TIMESTAMPTZ_DATA_TYPES = new Set([
  'timestamp with time zone',
  'timestamptz',
  'timestamp_tz',
]);

export function normalizeProjectionDataType(dataType: unknown): string {
  return typeof dataType === 'string' ? dataType.trim().toLowerCase().replaceAll(/\s+/g, ' ') : '';
}

type PostgresSourceDataType = DvtSubstraitJoinDataType | 'i32';

export function resolvePostgresSourceDataType(physicalType: string): PostgresSourceDataType | null {
  const normalized = normalizeProjectionDataType(physicalType);
  if (normalized === 'integer' || normalized === 'int4') return 'i32';
  return resolveJoinDataType(normalized);
}

export function resolvePostgresInputDataType(
  physicalType: string
): DvtSubstraitJoinDataType | null {
  return resolveJoinDataType(normalizeProjectionDataType(physicalType));
}

function resolveJoinDataType(normalized: string): DvtSubstraitJoinDataType | null {
  if (STRING_DATA_TYPES.has(normalized)) return 'string';
  if (TIMESTAMPTZ_DATA_TYPES.has(normalized)) return 'precisionTimestampTz';
  if (normalized === 'bool' || normalized === 'boolean') return 'bool';
  if (['bigint', 'int8', 'int64', 'i64'].includes(normalized)) return 'i64';
  if (['double precision', 'double', 'float8', 'fp64'].includes(normalized)) return 'fp64';
  return normalized === 'precisiontimestamptz' ? 'precisionTimestampTz' : null;
}

export function sourceFieldType(dataType: PostgresSourceDataType | null, nullable: boolean): Type {
  if (dataType === null) return create(TypeSchema, { kind: { case: 'unbound', value: {} } });
  const nullability = nullable ? Type_Nullability.NULLABLE : Type_Nullability.REQUIRED;
  const builders: Record<PostgresSourceDataType, () => Type> = {
    string: () => create(TypeSchema, { kind: { case: 'string', value: { nullability } } }),
    bool: () => create(TypeSchema, { kind: { case: 'bool', value: { nullability } } }),
    i32: () => create(TypeSchema, { kind: { case: 'i32', value: { nullability } } }),
    i64: () => create(TypeSchema, { kind: { case: 'i64', value: { nullability } } }),
    fp64: () => create(TypeSchema, { kind: { case: 'fp64', value: { nullability } } }),
    precisionTimestampTz: () =>
      create(TypeSchema, {
        kind: { case: 'precisionTimestampTz', value: { nullability, precision: 3 } },
      }),
  };
  return builders[dataType]();
}
