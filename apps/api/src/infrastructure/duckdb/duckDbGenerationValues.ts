/** Translate validated primitives to native column vectors, preserving fixed scale and calendar days. */
import type { DuckDBDataChunk, DuckDBValue } from '@duckdb/node-api';

import type { GenerationColumn, GenerationCell } from '../../domain/localDataBatch.js';
import { localDecimal } from '../../domain/localDataExactValues.js';

import { DuckDbGenerationError } from './duckDbGenerationProfile.js';

type Native = typeof import('@duckdb/node-api');
function unchanged(type: string): type is 'BIGINT' | 'BOOLEAN' | 'VARCHAR' {
  return ['BIGINT', 'BOOLEAN', 'VARCHAR'].includes(type);
}
function vector(native: Native, type: string) {
  const decimal = localDecimal(type);
  if (decimal) {
    const { width, scale } = decimal;
    return {
      type: native.DECIMAL(width, scale),
      encode: (v: GenerationCell) =>
        v === null
          ? null
          : new native.DuckDBDecimalValue(BigInt(String(v).replace('.', '')), width, scale),
    };
  }
  if (type === 'DATE')
    return {
      type: native.DATE,
      encode: (v: GenerationCell) =>
        v === null
          ? null
          : new native.DuckDBDateValue(Date.parse(String(v) + 'T00:00:00Z') / 86400000),
    };
  if (unchanged(type)) return { type: native[type], encode: (v: GenerationCell) => v };
  throw new DuckDbGenerationError('UNSUPPORTED_SCHEMA');
}

export async function generationChunk(
  columns: readonly GenerationColumn[],
  rows: GenerationCell[][]
): Promise<DuckDBDataChunk> {
  const native = await import('@duckdb/node-api');
  const vectors = columns.map((c) => vector(native, c.localType));
  const chunk = native.DuckDBDataChunk.create(vectors.map((v) => v.type));
  chunk.setRows(rows.map((row) => vectors.map((v, i) => v.encode(row[i]!))));
  return chunk;
}

export async function generationRows(rows: DuckDBValue[][]): Promise<unknown[][]> {
  const { DuckDBDateValue, DuckDBDecimalValue } = await import('@duckdb/node-api');
  return rows.map((row) =>
    row.map((cell) =>
      cell instanceof DuckDBDateValue || cell instanceof DuckDBDecimalValue ? cell.toString() : cell
    )
  );
}
