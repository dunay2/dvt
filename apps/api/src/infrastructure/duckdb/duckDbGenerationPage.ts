/** Owned concern: read exact typed rows from a committed generation in its existing transaction. */
import type { DuckDBConnection } from '@duckdb/node-api';

import type {
  LocalDataGenerationPage,
  LocalDataPageSelection,
} from '../../application/ports/localDataPlane.js';

import { readCommittedRelation } from './duckDbCommittedGenerations.js';
import { validateGenerationStoredRows } from './duckDbGenerationProfile.js';
import { generationRows } from './duckDbGenerationValues.js';
const PAGE_TIMEOUT_MS = 5000;

export async function readGenerationPage(
  connection: DuckDBConnection,
  page: LocalDataPageSelection,
  access: globalThis.AbortSignal
): Promise<LocalDataGenerationPage | null> {
  const signal = globalThis.AbortSignal.any([
    access,
    globalThis.AbortSignal.timeout(PAGE_TIMEOUT_MS),
  ]);
  const interrupt = () => connection.interrupt();
  signal.addEventListener('abort', interrupt, { once: true });
  try {
    signal.throwIfAborted();
    const stored = await readCommittedRelation(connection, page.localDatasetId, page.generationId);
    signal.throwIfAborted();
    if (stored === null) return null;
    return await selectPage(connection, stored, page, signal);
  } finally {
    signal.removeEventListener('abort', interrupt);
  }
}

async function selectPage(
  connection: DuckDBConnection,
  stored: NonNullable<Awaited<ReturnType<typeof readCommittedRelation>>>,
  page: LocalDataPageSelection,
  signal: globalThis.AbortSignal
): Promise<LocalDataGenerationPage> {
  const result = await connection.runAndReadAll(
    `SELECT * FROM ${stored.relation} ORDER BY ALL ASC NULLS LAST LIMIT $1 OFFSET $2`,
    [page.limit, page.offset]
  );
  signal.throwIfAborted();
  return {
    generation: stored.manifest,
    rows: validateGenerationStoredRows(
      stored.manifest.request.schema.columns,
      await generationRows(result.getRows())
    ),
  };
}
