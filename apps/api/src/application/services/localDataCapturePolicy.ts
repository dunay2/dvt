/**
 * Owned concern: validate capture intent and derive immutable evidence without I/O.
 * @baseline #3394: Source/Capture/Generation identities and coverage remain in contracts.
 * @decision Keep parsing, batch ownership and manifest derivation outside orchestration.
 * @consequence Structural snapshots are not provider type validation, authorization or publication.
 */
import {
  LocalDataCaptureCommandV1Schema,
  LocalDataAcquisitionRequestV1Schema,
  LocalDataGenerationManifestV1Schema,
  createLocalDataRequestFingerprintV1,
  createLocalDataSchemaDigestV1,
  type LocalDataAcquisitionRequestV1,
  type LocalDataSchemaV1,
} from '@dvt/contracts';

import type { RemoteDatasetBatch } from '../ports/localDataAcquisition.js';

type CaptureFailure =
  | 'INVALID_INPUT'
  | 'SOURCE_READ'
  | 'STORAGE'
  | 'HEAD_CONFLICT'
  | 'CLEANUP_FAILED'
  | 'SOURCE_REJECTED'
  | 'SOURCE_BINDING_CHANGED'
  | 'CANCELLED'
  | 'CAPTURE_BUDGET'
  | 'CAPTURE_TIMEOUT'
  | 'INVALID_BATCH'
  | 'UNSUPPORTED_SOURCE'
  | 'UNSUPPORTED_SCHEMA'
  | 'INVALID_EVIDENCE';

export class LocalDataCaptureError extends Error {
  public constructor(
    readonly code: CaptureFailure,
    readonly diagnostic?: Readonly<{ column: string | undefined }>
  ) {
    super(`LOCAL capture rejected: ${code}`);
    this.name = 'LocalDataCaptureError';
  }
}

export function parseCaptureCommand(input: unknown) {
  const parsed = LocalDataCaptureCommandV1Schema.safeParse(input);
  if (!parsed.success) throw new LocalDataCaptureError('INVALID_INPUT');
  const command = parsed.data;
  Object.freeze(command.sourceRef.connectionRef);
  Object.freeze(command.sourceRef);
  Object.freeze(command.policy);
  return Object.freeze(command);
}
export type CaptureCommand = ReturnType<typeof parseCaptureCommand>;
export type CaptureEvidence = Readonly<{
  request: LocalDataAcquisitionRequestV1;
  generationId: string;
  observedAt: string;
  rows: bigint;
  bytes: bigint;
  eof: boolean;
}>;

export function createCaptureRequest(
  command: CaptureCommand,
  schema: LocalDataSchemaV1,
  providerContextSha256: string
): LocalDataAcquisitionRequestV1 {
  const request = LocalDataAcquisitionRequestV1Schema.parse({
    schemaVersion: 'local-data-acquisition-request.v1',
    sourceRef: command.sourceRef,
    policy: command.policy,
    schema,
    providerContextSha256,
  });
  Object.freeze(request.sourceRef.connectionRef);
  Object.freeze(request.sourceRef);
  Object.freeze(request.policy);
  request.schema.columns.forEach(Object.freeze);
  Object.freeze(request.schema.columns);
  Object.freeze(request.schema);
  return Object.freeze(request);
}

/** Own row containers and primitive evidence before any callback; adapters still validate cell types. */
export function snapshotCaptureBatch(
  input: RemoteDatasetBatch,
  requested: number,
  columnCount: number
): RemoteDatasetBatch {
  if (!input) throw new LocalDataCaptureError('INVALID_BATCH');
  const { rows, logicalBytes, endOfSource } = input;
  validateBatchEnvelope(input, requested);
  const ownedRows = Array.from(rows, (row) => ownBatchRow(row, columnCount));
  return Object.freeze({ rows: Object.freeze(ownedRows), logicalBytes, endOfSource });
}

function validateBatchEnvelope(
  { rows, endOfSource, logicalBytes }: RemoteDatasetBatch,
  requested: number
): void {
  if (!Array.isArray(rows)) throw new LocalDataCaptureError('INVALID_BATCH');
  if (rows.length > requested) throw new LocalDataCaptureError('INVALID_BATCH');
  validateBatchEvidence(endOfSource, logicalBytes);
  if (rows.length === 0) validateEmptyBatch(endOfSource, logicalBytes);
}

function validateBatchEvidence(endOfSource: boolean, logicalBytes: number): void {
  if (typeof endOfSource !== 'boolean') throw new LocalDataCaptureError('INVALID_BATCH');
  if (!Number.isSafeInteger(logicalBytes) || logicalBytes < 0)
    throw new LocalDataCaptureError('INVALID_BATCH');
}

function validateEmptyBatch(endOfSource: boolean, logicalBytes: number): void {
  if (!endOfSource || logicalBytes !== 0) throw new LocalDataCaptureError('INVALID_BATCH');
}

function ownBatchRow(row: readonly unknown[], columnCount: number): readonly unknown[] {
  if (!Array.isArray(row) || row.length !== columnCount)
    throw new LocalDataCaptureError('INVALID_BATCH');
  return Object.freeze(Array.from(row));
}

export function createCaptureManifest(
  command: CaptureCommand,
  evidence: CaptureEvidence,
  createdAt: string
) {
  if (command.policy.kind === 'full' && !evidence.eof) {
    throw new LocalDataCaptureError('INVALID_EVIDENCE');
  }
  return LocalDataGenerationManifestV1Schema.parse({
    schemaVersion: 'local-data-generation.v1',
    localDatasetId: command.localDatasetId,
    captureId: command.captureId,
    generationId: evidence.generationId,
    request: evidence.request,
    requestFingerprint: createLocalDataRequestFingerprintV1(evidence.request),
    schemaSha256: createLocalDataSchemaDigestV1(evidence.request.schema),
    coverage:
      command.policy.kind === 'full' ? { kind: 'full', eofObserved: true } : { kind: 'sample' },
    completionReason: evidence.eof ? 'source-exhausted' : 'sample-target-reached',
    rowCount: evidence.rows.toString(),
    logicalByteCount: evidence.bytes.toString(),
    sourceObservation: { observedAt: evidence.observedAt },
    createdAt,
  });
}
