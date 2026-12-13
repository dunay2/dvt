/**
 * Owned concern: decode one bounded positional PostgreSQL text batch without precision loss.
 * @baseline ADR-0058: Warehouse Source Import Rails
 * @decision Bind supported OIDs and fixed numeric precision before reading any rows.
 * @consequence This codec neither opens a connection nor attests source authorization or EOF.
 */
import type { LocalDataSchemaV1 } from '@dvt/contracts';

import {
  MAX_BATCH_BYTES,
  isValidGenerationText,
  MAX_BATCH_ROWS,
  MAX_BATCH_COLUMNS,
  validateLocalDataBatch,
  type GenerationCell,
} from '../../domain/localDataBatch.js';

import {
  PostgresLocalDataCodecError,
  postgresColumn,
  type PostgresLocalDataField,
} from './postgresLocalDataSchema.js';

export {
  PostgresLocalDataCodecError,
  type PostgresLocalDataField,
} from './postgresLocalDataSchema.js';

export type PostgresLocalDataBatchCodec = Readonly<{
  schema: LocalDataSchemaV1;
  decode: (input: readonly (readonly unknown[])[]) => Readonly<{
    rows: GenerationCell[][];
    decodedTextBytes: number;
    logicalBytes: number;
  }>;
}>;

function decodeCell(type: string, value: unknown, nullable: boolean): GenerationCell {
  if (value === null && nullable) return null;
  return decodeValue(type, value);
}

function decodeValue(type: string, value: unknown) {
  if (!isValidGenerationText(value) || value.includes('\0'))
    throw new PostgresLocalDataCodecError('INVALID_POSTGRES_BATCH');
  switch (type) {
    case 'int4':
      return decodeInteger(value, 31n);
    case 'int8':
      return decodeInteger(value, 63n);
    case 'bool':
      return decodeBool(value);
    default:
      return value;
  }
}

function decodeInteger(value: string, signBit: bigint): bigint {
  // PostgreSQL text int8 is canonical decimal, at most 20 characters including sign.
  if (value.length > 20 || !/^(?:0|-?[1-9][0-9]*)$/u.test(value)) {
    throw new PostgresLocalDataCodecError('INVALID_POSTGRES_BATCH');
  }
  const integer = BigInt(value);
  if (integer < -(1n << signBit) || integer >= 1n << signBit) {
    throw new PostgresLocalDataCodecError('INVALID_POSTGRES_BATCH');
  }
  return integer;
}
function decodeBool(value: string): boolean {
  if (value === 't') return true;
  if (value === 'f') return false;
  throw new PostgresLocalDataCodecError('INVALID_POSTGRES_BATCH');
}

function boundedArray(items: readonly unknown[], limit: number) {
  return Array.isArray(items) && items.length >= 1 && items.length <= limit;
}

function decodeBatch(
  columns: LocalDataSchemaV1['columns'],
  input: readonly (readonly unknown[])[]
) {
  if (!boundedArray(input, MAX_BATCH_ROWS))
    throw new PostgresLocalDataCodecError('INVALID_POSTGRES_BATCH');
  let decodedTextBytes = 0;
  const rows = Array.from(input, (row) => {
    if (!Array.isArray(row) || row.length !== columns.length)
      throw new PostgresLocalDataCodecError('INVALID_POSTGRES_BATCH');
    return columns.map((column) => {
      const value: unknown = row[column.ordinal];
      const cell = decodeCell(column.sourceType, value, column.nullable);
      if (typeof value === 'string') decodedTextBytes += Buffer.byteLength(value, 'utf8');
      if (decodedTextBytes > MAX_BATCH_BYTES)
        throw new PostgresLocalDataCodecError('INVALID_POSTGRES_BATCH');
      return cell;
    });
  });
  try {
    return { ...validateLocalDataBatch(columns, rows), decodedTextBytes };
  } catch {
    throw new PostgresLocalDataCodecError('INVALID_POSTGRES_BATCH');
  }
}

/** Raw text only. The reader supplies array rows and query-local parsers. */
export function createPostgresLocalDataBatchCodec(
  fields: readonly PostgresLocalDataField[]
): PostgresLocalDataBatchCodec {
  if (!boundedArray(fields, MAX_BATCH_COLUMNS))
    throw new PostgresLocalDataCodecError('UNSUPPORTED_POSTGRES_SCHEMA');
  const columns = Array.from(fields, postgresColumn);
  Object.freeze(columns);
  const schema: LocalDataSchemaV1 = Object.freeze({
    schemaVersion: 'local-data-schema.v1',
    columns,
  });
  return Object.freeze({
    schema,
    decode: (input: readonly (readonly unknown[])[]) => decodeBatch(columns, input),
  });
}
