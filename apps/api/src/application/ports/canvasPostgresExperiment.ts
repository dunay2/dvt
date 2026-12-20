/** Boundaries for an authorized, measured Preview. No SQL or identifiers originate in the UI. */
import type {
  CanvasPostgresExperiment,
  DvtSubstraitSemanticDocumentV1,
  PostgresExperimentAttempt,
  PostgresExperimentSnapshot,
  PostgresExperimentVariant,
  WorkspaceGraphDraftScope,
} from '@dvt/contracts';
import type { PostgresJoinVariant } from '@dvt/postgres-projection';

import type { CanvasTransformDataSampleProbeInput } from './canvasTransformDataSample.js';

export type StoredExperiment = Readonly<{
  bindingSha256: string;
  evidence: CanvasPostgresExperiment;
}>;

export interface ICanvasExperimentStore {
  find(scope: WorkspaceGraphDraftScope, requestId: string): Promise<StoredExperiment | null>;
  list(
    scope: WorkspaceGraphDraftScope,
    bindingSha256: string
  ): Promise<readonly StoredExperiment[]>;
  /** A losing concurrent caller must read the winner and never re-run it. */
  reserve(record: StoredExperiment): Promise<boolean>;
  advance(previous: StoredExperiment, next: CanvasPostgresExperiment): Promise<void>;
}

export type PreviewArtifact = Readonly<{
  document: DvtSubstraitSemanticDocumentV1;
  sql: string;
  statement: string;
}>;
export interface IPreviewArtifacts {
  publish(tenantId: string, variant: PreviewArtifact): Promise<PostgresExperimentVariant>;
  verify(tenantId: string, variant: PostgresExperimentVariant): Promise<PreviewArtifact>;
}

export type PreviewMeasurementInput = Readonly<{
  credentialRef: string;
  database: string;
  keys: PostgresJoinVariant['keys'];
  ordered: boolean;
  limit: number;
  variants: Readonly<{ A: PreviewArtifact; B: PreviewArtifact }>;
}>;
export interface IPreviewMeasurementObserver {
  observe(snapshot: PostgresExperimentSnapshot): Promise<void>;
  record(attempt: PostgresExperimentAttempt): Promise<void>;
}
export interface IPostgresExperimentProbe {
  statement(sql: string, order: CanvasTransformDataSampleProbeInput['orderBy']): string;
  measure(
    input: PreviewMeasurementInput,
    observer: IPreviewMeasurementObserver
  ): Promise<'completed' | 'different' | 'timeout' | 'failed'>;
}

export class ExperimentUnavailable extends Error {
  constructor(
    readonly reason: 'variant_unavailable' | 'artifact_unavailable' | 'storage_unavailable'
  ) {
    super(reason);
    this.name = 'ExperimentUnavailable';
  }
}
