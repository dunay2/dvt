/** Keep RowDescription with an array-mode portal batch, including an empty first batch. */
import type { QueryResult } from 'pg';
import type Cursor from 'pg-cursor';

export type NativeBatch = Readonly<{ rows: unknown[][]; result?: QueryResult }>;

export function readPostgresCursorBatch(
  cursor: Cursor<unknown[]>,
  maxRows: number
): Promise<NativeBatch> {
  return new Promise((resolve, reject) => {
    cursor.read(maxRows, (error, rows, result) =>
      error ? reject(error) : resolve({ rows, ...(result ? { result } : {}) })
    );
  });
}
