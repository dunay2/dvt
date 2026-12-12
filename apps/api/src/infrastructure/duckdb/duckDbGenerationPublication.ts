/** Owned concern: seal a valid generation and compare-and-swap its dataset head. */
import { isDeepStrictEqual } from 'node:util';

import type { DuckDBConnection } from '@duckdb/node-api';
import { MAX_LOCAL_DATA_DATASETS, type LocalDataGenerationManifestV1 } from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';

import type { LocalDataCaptureReceipt } from '../../application/ports/localDataAcquisition.js';

import { readStoredGeneration } from './duckDbCommittedGenerations.js';
import {
  readCount,
  readGenerationStage,
  type GenerationStage,
} from './duckDbGenerationMetadata.js';
import { DuckDbGenerationError } from './duckDbGenerationProfile.js';
import { validateGenerationRelation } from './duckDbGenerationRelation.js';

const MAX_RESERVED_GENERATIONS = 128;

export async function reserveGenerationSlot(c: DuckDBConnection, dataset: string): Promise<void> {
  // Concurrent reservations conflict on the same row. The count and new stage commit together.
  await c.run('UPDATE dvt_meta.storage_info SET version=version WHERE singleton=true');
  const result = await c.runAndReadAll(
    `
    SELECT count(*), count(DISTINCT local_dataset_id), count(*) FILTER (WHERE local_dataset_id=$1)
    FROM dvt_meta.staged_captures`,
    [dataset]
  );
  const [generations, datasets, existing] = result.getRows()[0] ?? [];
  if (readCount(generations) >= MAX_RESERVED_GENERATIONS)
    throw new DuckDbGenerationError('CAPTURE_BUDGET');
  if (readCount(existing) > 0n) return;
  if (readCount(datasets) >= MAX_LOCAL_DATA_DATASETS)
    throw new DuckDbGenerationError('CAPTURE_BUDGET');
}

export async function publishGeneration(
  connection: DuckDBConnection,
  manifest: LocalDataGenerationManifestV1
): Promise<LocalDataCaptureReceipt> {
  const stage = await readGenerationStage(connection, manifest.captureId);
  assertManifestStage(stage, manifest);
  if (stage.sealed) return recoverPublishedGeneration(connection, stage, manifest);

  assertManifestCounts(stage, manifest);
  await validateGenerationRelation(connection, stage);
  await connection.run('INSERT INTO dvt_meta.generation_manifests VALUES ($1,$2,$3,$4,$5,$6)', [
    manifest.generationId,
    stage.dataset,
    stage.capture,
    stage.fingerprint,
    stage.key,
    jcsCanonicalize(manifest),
  ]);
  await connection.run('UPDATE dvt_meta.staged_captures SET sealed=true WHERE capture_id=$1', [
    stage.capture,
  ]);
  await compareAndSwapHead(connection, stage);
  return { disposition: 'published', generation: manifest };
}

function assertManifestStage(
  stage: GenerationStage,
  manifest: LocalDataGenerationManifestV1
): void {
  const actual = [stage.dataset, stage.generation, stage.fingerprint];
  const expected = [manifest.localDatasetId, manifest.generationId, manifest.requestFingerprint];
  if (!isDeepStrictEqual(actual, expected)) throw new DuckDbGenerationError('MANIFEST_MISMATCH');
}

function assertManifestCounts(
  stage: GenerationStage,
  manifest: LocalDataGenerationManifestV1
): void {
  if (stage.rows !== BigInt(manifest.rowCount))
    throw new DuckDbGenerationError('ROW_COUNT_MISMATCH');
  if (manifest.logicalByteCount === undefined) return;
  if (stage.bytes !== BigInt(manifest.logicalByteCount))
    throw new DuckDbGenerationError('ROW_COUNT_MISMATCH');
}

async function recoverPublishedGeneration(
  connection: DuckDBConnection,
  stage: GenerationStage,
  manifest: LocalDataGenerationManifestV1
): Promise<LocalDataCaptureReceipt> {
  const prior = await readStoredGeneration(connection, stage.dataset, stage.generation);
  if (prior === null || jcsCanonicalize(prior) !== jcsCanonicalize(manifest))
    throw new DuckDbGenerationError('MANIFEST_MISMATCH');
  return { disposition: 'already_published', generation: prior };
}

async function compareAndSwapHead(
  connection: DuckDBConnection,
  stage: GenerationStage
): Promise<void> {
  const result =
    stage.expected === null
      ? await connection.runAndReadAll(
          `INSERT INTO dvt_meta.dataset_heads SELECT $1,$2
      WHERE NOT EXISTS (SELECT 1 FROM dvt_meta.dataset_heads WHERE local_dataset_id=$1) RETURNING generation_id`,
          [stage.dataset, stage.generation]
        )
      : await connection.runAndReadAll(
          `UPDATE dvt_meta.dataset_heads SET generation_id=$1
      WHERE local_dataset_id=$2 AND generation_id=$3 RETURNING generation_id`,
          [stage.generation, stage.dataset, stage.expected]
        );
  if (result.getRows().length !== 1) throw new DuckDbGenerationError('HEAD_CONFLICT');
}
