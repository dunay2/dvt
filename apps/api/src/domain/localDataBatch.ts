/**
 * Owned concern: exact primitive rows and bounded capture budgets shared by LOCAL adapters.
 * @baseline #3394: validate each admitted generation type before storage and after readback.
 * @decision Domain values know neither provider OIDs nor SQL, connections or physical storage.
 * @consequence Logical byte limits are not wire, disk or process-memory quotas.
 */
import { acceptsDecimal, isLocalDate, localDecimal } from './localDataExactValues.js';

type BatchFailure = 'INVALID_INPUT' | 'UNSUPPORTED_SCHEMA' | 'INVALID_BATCH';
export class LocalDataBatchError extends Error {
  public constructor(readonly code: BatchFailure) {
    super(`Local data batch rejected: ${code}`);
    this.name = 'LocalDataBatchError';
  }
}
export type GenerationColumn = Readonly<{ ordinal: number; localType: string; nullable: boolean }>;
export type GenerationCell = bigint | boolean | string | null;
export type GenerationLimits = Readonly<{ maxRows: number; maxLogicalBytes: number }>;
export const MAX_BATCH_ROWS = 1024;
export const MAX_BATCH_BYTES = 1048576;
export const MAX_BATCH_COLUMNS = 32;

type GenerationCellGuard = (value: unknown) => value is Exclude<GenerationCell, null>;
const localTypes: ReadonlyMap<string, GenerationCellGuard> = new Map<string, GenerationCellGuard>([
  ['DATE', isLocalDate],
  ['BIGINT', isSignedBigint],
  ['BOOLEAN', (value: unknown): value is boolean => typeof value === 'boolean'],
  ['VARCHAR', isValidGenerationText],
]);

export function validateLocalDataLimits(limits: GenerationLimits): GenerationLimits {
  if (!limits) throw new LocalDataBatchError('INVALID_INPUT');
  return Object.freeze({
    maxRows: captureLimit(limits.maxRows, 100000),
    maxLogicalBytes: captureLimit(limits.maxLogicalBytes, 16777216),
  });
}

function captureLimit(value: number, maximum: number): number {
  if (!isWithinLimit(value, maximum)) throw new LocalDataBatchError('INVALID_INPUT');
  return value;
}

function isWithinLimit(value: number, maximum: number): boolean {
  return Number.isSafeInteger(value) && value >= 1 && value <= maximum;
}

/** Validate every ordinal, including holes; Array.some would skip sparse descriptors. */
export function validateLocalDataColumns(columns: readonly GenerationColumn[]): void {
  if (!Array.isArray(columns) || !isWithinLimit(columns.length, MAX_BATCH_COLUMNS)) {
    throw new LocalDataBatchError('UNSUPPORTED_SCHEMA');
  }
  for (let i = 0; i < columns.length; i++) {
    if (!Object.hasOwn(columns, i) || !isGenerationColumn(columns[i], i)) {
      throw new LocalDataBatchError('UNSUPPORTED_SCHEMA');
    }
  }
}

function isGenerationColumn(column: GenerationColumn | undefined, ordinal: number): boolean {
  if (!column || typeof column !== 'object') return false;
  return (
    column.ordinal === ordinal &&
    typeof column.nullable === 'boolean' &&
    (localTypes.has(column.localType) || localDecimal(column.localType) !== undefined)
  );
}

/** Defensive row copies contain only primitives: null=1, bool=1, int64=8, text=UTF-8 bytes. */
export function validateLocalDataBatch(
  columns: readonly GenerationColumn[],
  input: readonly (readonly unknown[])[]
): Readonly<{ rows: GenerationCell[][]; logicalBytes: number }> {
  validateLocalDataColumns(columns);
  if (!Array.isArray(input) || !isWithinLimit(input.length, MAX_BATCH_ROWS)) {
    throw new LocalDataBatchError('INVALID_BATCH');
  }
  let logicalBytes = 0;
  const rows = Array.from(input, (row) =>
    copyGenerationRow(columns, row, (column, value) => {
      const cell = validateGenerationCell(column, value);
      logicalBytes += logicalCellBytes(cell);
      if (logicalBytes > MAX_BATCH_BYTES) throw new LocalDataBatchError('INVALID_BATCH');
      return cell;
    })
  );
  return { rows, logicalBytes };
}

/** A read page can contain rows from several valid capture batches. */
export function validateLocalDataStoredRows(
  columns: readonly GenerationColumn[],
  input: readonly (readonly unknown[])[]
): GenerationCell[][] {
  validateLocalDataColumns(columns);
  if (!Array.isArray(input)) throw new LocalDataBatchError('INVALID_BATCH');
  return Array.from(input, (row) => copyGenerationRow(columns, row, validateGenerationCell));
}

function copyGenerationRow(
  columns: readonly GenerationColumn[],
  row: readonly unknown[],
  copyCell: (column: GenerationColumn, value: unknown) => GenerationCell
): GenerationCell[] {
  if (!Array.isArray(row) || row.length !== columns.length)
    throw new LocalDataBatchError('INVALID_BATCH');
  return columns.map((column, index) => copyCell(column, row[index]));
}

function validateGenerationCell(column: GenerationColumn, value: unknown): GenerationCell {
  if (value === null && column.nullable) return null;
  const accepts = localTypes.get(column.localType);
  if (accepts?.(value) || acceptsDecimal(column.localType, value)) return value;
  throw new LocalDataBatchError('INVALID_BATCH');
}

function isSignedBigint(value: unknown): value is bigint {
  return typeof value === 'bigint' && value >= -(1n << 63n) && value < 1n << 63n;
}

export function isValidGenerationText(value: unknown): value is string {
  return (
    typeof value === 'string' && value.length <= MAX_BATCH_BYTES && !/[\uD800-\uDFFF]/u.test(value)
  );
}

function logicalCellBytes(cell: GenerationCell): number {
  if (typeof cell === 'string') return Buffer.byteLength(cell, 'utf8');
  return typeof cell === 'bigint' ? 8 : 1;
}
