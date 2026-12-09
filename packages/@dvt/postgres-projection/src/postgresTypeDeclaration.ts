/** Decode the SQL declaration returned by pg_catalog.format_type, retaining its modifiers. */
import { isAdmittedPostgresCharLength, isAdmittedPostgresDecimal } from '@dvt/contracts';

type Primitive =
  'bool' | 'i16' | 'i32' | 'i64' | 'fp32' | 'fp64' | 'date' | 'string' | 'binary' | 'uuid';
export type PostgresTypeDeclaration =
  | { kind: Primitive }
  | { kind: 'varchar' | 'fixedChar'; length: number }
  | { kind: 'precisionTimestamp' | 'precisionTimestampTz'; precision: number }
  | { kind: 'decimal'; precision: number; scale: number };

const primitives = new Map<string, Primitive>([
  ['bool', 'bool'],
  ['boolean', 'bool'],
  ['int2', 'i16'],
  ['smallint', 'i16'],
  ['i16', 'i16'],
  ['int', 'i32'],
  ['int4', 'i32'],
  ['integer', 'i32'],
  ['i32', 'i32'],
  ['int8', 'i64'],
  ['bigint', 'i64'],
  ['int64', 'i64'],
  ['i64', 'i64'],
  ['real', 'fp32'],
  ['float4', 'fp32'],
  ['fp32', 'fp32'],
  ['double precision', 'fp64'],
  ['float8', 'fp64'],
  ['double', 'fp64'],
  ['fp64', 'fp64'],
  ['date', 'date'],
  ['uuid', 'uuid'],
  ['bytea', 'binary'],
  ['binary', 'binary'],
  ['text', 'string'],
  ['string', 'string'],
  ['varchar', 'string'],
  ['character varying', 'string'],
]);

export function normalizeProjectionDataType(dataType: unknown): string {
  return typeof dataType === 'string' ? dataType.trim().toLowerCase().replaceAll(/\s+/g, ' ') : '';
}

function decimalDeclaration(sql: string): PostgresTypeDeclaration | null {
  const match = /^(?:numeric|decimal)\s*\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\)$/.exec(sql);
  if (match == null) return null;
  const precision = Number(match[1]);
  const scale = Number(match[2] ?? 0);
  return isAdmittedPostgresDecimal(precision, scale) ? { kind: 'decimal', precision, scale } : null;
}

function timestampDeclaration(sql: string): PostgresTypeDeclaration | null {
  const match = /^timestamp\s*(?:\(\s*([0-6])\s*\))?(?:\s*(with|without) time zone)?$/.exec(sql);
  if (match != null) {
    const kind = match[2] === 'with' ? 'precisionTimestampTz' : 'precisionTimestamp';
    return { kind, precision: Number(match[1] ?? 6) };
  }
  const tz = /^(?:timestamptz|timestamp_tz)\s*(?:\(\s*([0-6])\s*\))?$/.exec(sql);
  return tz == null ? null : { kind: 'precisionTimestampTz', precision: Number(tz[1] ?? 6) };
}

function characterDeclaration(sql: string): PostgresTypeDeclaration | null {
  if (sql === 'bpchar') return null;
  const match = /^(bpchar|char|character|character varying|varchar)\s*(?:\(\s*(\d+)\s*\))?$/.exec(
    sql
  );
  if (match == null) return null;
  const length = Number(match[2] ?? 1);
  if (!isAdmittedPostgresCharLength(length)) return null;
  const kind = match[1] === 'varchar' || match[1] === 'character varying' ? 'varchar' : 'fixedChar';
  return { kind, length };
}

export function postgresTypeDeclaration(physical: string): PostgresTypeDeclaration | null {
  const sql = normalizeProjectionDataType(physical);
  const kind = primitives.get(sql);
  if (kind != null) return { kind };
  return decimalDeclaration(sql) ?? timestampDeclaration(sql) ?? characterDeclaration(sql);
}
