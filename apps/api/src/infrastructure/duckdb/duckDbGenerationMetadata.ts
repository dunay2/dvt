/**
 * Owned concern: versioned, scoped DuckDB metadata and validation of internal generation locators.
 * @baseline ADR-0058: Warehouse Source Import Rails
 * @decision Keep staging outside READY; bind values and validate persisted contracts on every read.
 * @consequence This module is infrastructure-only; metadata corruption never becomes an empty dataset.
 */
import { isDeepStrictEqual } from 'node:util';

import type { DuckDBConnection, DuckDBValue } from '@duckdb/node-api';
import {
  LocalDataAcquisitionRequestV1Schema,
  LocalDataCaptureIdV1Schema,
  LocalDataGenerationIdV1Schema,
  LocalDatasetIdV1Schema,
  createLocalDataRequestFingerprintV1,
  type LocalDataAcquisitionRequestV1,
} from '@dvt/contracts';

import {
  DuckDbGenerationError,
  generationColumnSql,
  internalGenerationRelation,
} from './duckDbGenerationProfile.js';

const TABLES = ['dataset_heads', 'generation_manifests', 'staged_captures', 'storage_info'];
const VERSION = 'local-generation-store.v1';
export type GenerationStage = Readonly<{
  dataset: string;
  capture: string;
  generation: string;
  request: LocalDataAcquisitionRequestV1;
  fingerprint: string;
  expected: string | null;
  key: string;
  rows: bigint;
  bytes: bigint;
  sealed: boolean;
}>;

export async function initializeGenerationMetadata(
  c: DuckDBConnection,
  scopeJson: string
): Promise<void> {
  if (!(await hasCompleteGenerationCatalog(c))) {
    // Only a genuinely absent reserved catalog may bootstrap. Never rebuild over retained data.
    await c.run('CREATE SCHEMA dvt_meta; CREATE SCHEMA dvt_store');
    await c.run(
      'CREATE TABLE dvt_meta.storage_info (singleton BOOLEAN PRIMARY KEY CHECK(singleton), version VARCHAR NOT NULL, scope_json VARCHAR NOT NULL)'
    );
    await c.run(
      'CREATE TABLE dvt_meta.dataset_heads (local_dataset_id VARCHAR PRIMARY KEY, generation_id VARCHAR NOT NULL)'
    );
    await c.run(`CREATE TABLE dvt_meta.staged_captures (
      capture_id VARCHAR PRIMARY KEY, local_dataset_id VARCHAR NOT NULL, generation_id VARCHAR UNIQUE NOT NULL,
      request_json VARCHAR NOT NULL, request_fingerprint VARCHAR NOT NULL, expected_head VARCHAR,
      relation_key VARCHAR UNIQUE NOT NULL, row_count UBIGINT NOT NULL, logical_bytes UBIGINT NOT NULL,
      sealed BOOLEAN NOT NULL)`);
    await c.run(`CREATE TABLE dvt_meta.generation_manifests (
      generation_id VARCHAR PRIMARY KEY, local_dataset_id VARCHAR NOT NULL, capture_id VARCHAR UNIQUE NOT NULL,
      request_fingerprint VARCHAR NOT NULL, relation_key VARCHAR UNIQUE NOT NULL, manifest_json VARCHAR NOT NULL)`);
    await c.run('INSERT INTO dvt_meta.storage_info VALUES (true, $1, $2)', [VERSION, scopeJson]);
  }
  await validateGenerationStorageIdentity(c, scopeJson);
}
/** Read inside the caller's transaction; partial or altered reserved catalogs are not empty stores. */
async function hasCompleteGenerationCatalog(c: DuckDBConnection): Promise<boolean> {
  const schemas = (
    await c.runAndReadAll(
      "SELECT schema_name FROM information_schema.schemata WHERE schema_name IN ('dvt_meta','dvt_store') ORDER BY schema_name"
    )
  ).getRows();
  const tables = (
    await c.runAndReadAll(
      "SELECT table_name, table_type FROM information_schema.tables WHERE table_schema='dvt_meta' ORDER BY table_name"
    )
  ).getRows();
  if (schemas.length === 0 && tables.length === 0) return false;
  if (
    JSON.stringify(schemas) !== JSON.stringify([['dvt_meta'], ['dvt_store']]) ||
    JSON.stringify(tables) !== JSON.stringify(TABLES.map((name) => [name, 'BASE TABLE']))
  ) {
    throw new DuckDbGenerationError('CORRUPT_METADATA');
  }
  return true;
}
export async function validateGenerationStorageIdentity(c: DuckDBConnection, scopeJson: string) {
  if (!(await hasCompleteGenerationCatalog(c))) throw new DuckDbGenerationError('CORRUPT_METADATA');
  const rows = (
    await c.runAndReadAll('SELECT singleton, version, scope_json FROM dvt_meta.storage_info')
  ).getRows();
  if (!isDeepStrictEqual(rows, [[true, VERSION, scopeJson]])) {
    throw new DuckDbGenerationError('STORAGE_IDENTITY_MISMATCH');
  }
}
export async function readGenerationStage(
  c: DuckDBConnection,
  capture: string
): Promise<GenerationStage> {
  const rows = (
    await c.runAndReadAll(
      `SELECT local_dataset_id, capture_id, generation_id, request_json,
    request_fingerprint, expected_head, relation_key, row_count, logical_bytes, sealed
    FROM dvt_meta.staged_captures WHERE capture_id=$1`,
      [capture]
    )
  ).getRows();
  if (!rows.length) throw new DuckDbGenerationError('CAPTURE_MISSING');
  try {
    if (rows.length !== 1) throw new Error();
    return parseGenerationStage(rows[0]!);
  } catch {
    throw new DuckDbGenerationError('CORRUPT_METADATA');
  }
}

function parseGenerationStage(row: readonly DuckDBValue[]): GenerationStage {
  const [dataset, id, generation, json, fingerprint, expected, key, count, bytes, sealed] = row;
  const request = LocalDataAcquisitionRequestV1Schema.parse(JSON.parse(String(json)));
  generationColumnSql(request.schema.columns);
  internalGenerationRelation(key);
  if (fingerprint !== createLocalDataRequestFingerprintV1(request)) throw new Error();
  if (typeof sealed !== 'boolean') throw new Error();
  return {
    dataset: LocalDatasetIdV1Schema.parse(dataset),
    capture: LocalDataCaptureIdV1Schema.parse(id),
    generation: LocalDataGenerationIdV1Schema.parse(generation),
    request,
    fingerprint,
    expected: expected === null ? null : LocalDataGenerationIdV1Schema.parse(expected),
    key: String(key),
    rows: readCount(count),
    bytes: readCount(bytes),
    sealed,
  };
}

export function readCount(value: DuckDBValue | undefined): bigint {
  if (typeof value !== 'bigint' || value < 0n) throw new DuckDbGenerationError('CORRUPT_METADATA');
  return value;
}
