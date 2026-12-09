/** Owned concern: convert PostgreSQL result metadata and values into display-safe sample cells. */
import { types, type CustomTypesConfig } from 'pg';

// JavaScript Date adds a time to DATE and rounds native microseconds to milliseconds.
export const postgresSampleTypes: CustomTypesConfig = {
  getTypeParser(oid, format) {
    if (format !== 'binary' && [1082, 1114, 1184].includes(oid)) return String;
    return types.getTypeParser(oid, format);
  },
};

export function serializePostgresSampleCell(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return `\\x${value.toString('hex')}`;
  if (typeof value === 'object') {
    return JSON.stringify(value, (_key, nested) =>
      typeof nested === 'bigint' ? nested.toString() : nested
    );
  }
  return String(value);
}

const builtinTypeNames = new Map<number, string>([
  [16, 'boolean'],
  [17, 'bytea'],
  [20, 'bigint'],
  [21, 'smallint'],
  [23, 'integer'],
  [25, 'text'],
  [700, 'real'],
  [701, 'double precision'],
  [1042, 'bpchar'],
  [1043, 'character varying'],
  [1082, 'date'],
  [1083, 'time'],
  [1114, 'timestamp without time zone'],
  [114, 'json'],
  [1184, 'timestamp with time zone'],
  [1266, 'time with time zone'],
  [1700, 'numeric'],
  [2950, 'uuid'],
  [3802, 'jsonb'],
]);

export function postgresTypeNameFromDataTypeId(dataTypeId: number | undefined): string {
  return dataTypeId === undefined ? 'unknown' : (builtinTypeNames.get(dataTypeId) ?? 'unknown');
}
