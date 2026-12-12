/** Owned concern: resolve published READY manifests and their immutable local relations. */
import { isDeepStrictEqual } from 'node:util';

import type { DuckDBConnection, DuckDBValue } from '@duckdb/node-api';
import {
  LocalDataGenerationManifestV1Schema,
  MAX_LOCAL_DATA_DATASETS,
  type LocalDataGenerationManifestV1,
} from '@dvt/contracts';

import { readGenerationStage, type GenerationStage } from './duckDbGenerationMetadata.js';
import { DuckDbGenerationError, internalGenerationRelation } from './duckDbGenerationProfile.js';
import { validateGenerationRelation } from './duckDbGenerationRelation.js';

export async function readStoredGeneration(
  c: DuckDBConnection,
  dataset: string,
  generation: string
): Promise<LocalDataGenerationManifestV1 | null> {
  return (await readCommittedRelation(c, dataset, generation))?.manifest ?? null;
}

export async function listStoredGenerationHeads(
  c: DuckDBConnection
): Promise<readonly LocalDataGenerationManifestV1[]> {
  const rows = (
    await c.runAndReadAll(
      `
    SELECT h.local_dataset_id, h.generation_id, m.manifest_json FROM dvt_meta.dataset_heads AS h
    LEFT JOIN dvt_meta.generation_manifests AS m
      ON m.generation_id=h.generation_id AND m.local_dataset_id=h.local_dataset_id
    ORDER BY h.local_dataset_id DESC LIMIT $1`,
      [MAX_LOCAL_DATA_DATASETS]
    )
  ).getRows();
  return rows.map(([dataset, generation, json]) => {
    const manifest = parseStoredManifest(json);
    if (
      !isDeepStrictEqual([dataset, generation], [manifest.localDatasetId, manifest.generationId])
    ) {
      throw new DuckDbGenerationError('CORRUPT_METADATA');
    }
    return manifest;
  });
}

function parseStoredManifest(json: unknown): LocalDataGenerationManifestV1 {
  try {
    return LocalDataGenerationManifestV1Schema.parse(JSON.parse(String(json)));
  } catch {
    throw new DuckDbGenerationError('CORRUPT_METADATA');
  }
}

export async function readCommittedRelation(
  c: DuckDBConnection,
  dataset: string,
  generation: string
): Promise<Readonly<{ manifest: LocalDataGenerationManifestV1; relation: string }> | null> {
  const rows = (
    await c.runAndReadAll(
      `SELECT manifest_json, capture_id, request_fingerprint, relation_key
    FROM dvt_meta.generation_manifests WHERE local_dataset_id=$1 AND generation_id=$2`,
      [dataset, generation]
    )
  ).getRows();
  if (!rows.length) return null;
  if (rows.length !== 1) throw new DuckDbGenerationError('CORRUPT_METADATA');
  const [json, captureId, fingerprint, key] = rows[0]!;
  const manifest = parseStoredManifest(json);
  const stage = await readGenerationStage(c, manifest.captureId);
  assertCatalogEntry([dataset, generation, captureId, fingerprint, key], manifest, stage.key);
  assertSealedGeneration(stage, manifest);
  await validateGenerationRelation(c, stage);
  return { manifest, relation: internalGenerationRelation(stage.key) };
}

function assertCatalogEntry(
  row: readonly (DuckDBValue | undefined)[],
  manifest: LocalDataGenerationManifestV1,
  key: string
): void {
  const expected = [
    manifest.localDatasetId,
    manifest.generationId,
    manifest.captureId,
    manifest.requestFingerprint,
    key,
  ];
  if (!isDeepStrictEqual(row, expected)) throw new DuckDbGenerationError('CORRUPT_METADATA');
}

function assertSealedGeneration(
  stage: GenerationStage,
  manifest: LocalDataGenerationManifestV1
): void {
  const stored = [stage.dataset, stage.generation, stage.fingerprint, stage.rows, stage.sealed];
  const expected = [
    manifest.localDatasetId,
    manifest.generationId,
    manifest.requestFingerprint,
    BigInt(manifest.rowCount),
    true,
  ];
  if (!isDeepStrictEqual(stored, expected)) throw new DuckDbGenerationError('CORRUPT_METADATA');
  if (manifest.logicalByteCount === undefined) return;
  if (stage.bytes !== BigInt(manifest.logicalByteCount))
    throw new DuckDbGenerationError('CORRUPT_METADATA');
}
