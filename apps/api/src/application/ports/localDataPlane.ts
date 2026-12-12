/**
 * Owned concern: describe an authorized, row-free read of one LOCAL generation.
 * @baseline ADR-0058: Warehouse Source Import Rails
 * @decision Current principal/workspace authorization belongs to the application query.
 * @consequence No ID, hash, stored manifest or checkpoint can act as an authorization token.
 * @version 1.0.0
 */
import {
  LocalDataPreviewPageRequestV1Schema,
  type DataAccessSelection,
  type LocalDataGenerationManifestV1,
  type LocalDataPreviewPageRequestV1,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';

import type { AuthenticatedPrincipal } from '../../domain/auth/types.js';
import type { GenerationCell } from '../../domain/localDataBatch.js';

export type LocalDataOperationContext = Readonly<{
  principal: AuthenticatedPrincipal;
  scope: WorkspaceGraphDraftScope;
  requestId: string;
}>;

/** An exact committed outcome selector; it never requests another acquisition. */
export type LocalDataCaptureSelection = Readonly<{
  localDatasetId: string;
  captureId: string;
}>;

export type LocalDataPageSelection = Readonly<LocalDataPreviewPageRequestV1>;

export function isLocalDataPageSelection(page: LocalDataPageSelection): boolean {
  return LocalDataPreviewPageRequestV1Schema.safeParse(page).success;
}

export type LocalDataGenerationPage = Readonly<{
  generation: LocalDataGenerationManifestV1;
  rows: readonly (readonly GenerationCell[])[];
}>;

export interface ILocalDataGenerationPreview {
  readPage(
    context: LocalDataOperationContext,
    selection: LocalDataPageSelection,
    signal?: globalThis.AbortSignal
  ): Promise<LocalDataGenerationPage | null>;
}

export interface ILocalDataGenerationReader {
  listHeads(context: LocalDataOperationContext): Promise<readonly LocalDataGenerationManifestV1[]>;
  /**
   * The application query authorizes context before lookup and rechecks before returning.
   * null means absent within that authorized scope; adapter failures must not return null.
   * The returned manifest must match both selection IDs; no fallback to the latest head.
   */
  readGeneration(
    context: LocalDataOperationContext,
    selection: Extract<DataAccessSelection, { mode: 'local' }>
  ): Promise<LocalDataGenerationManifestV1 | null>;
  /** Same current view authorization; unpublished stages are not committed generations. */
  readCapture(
    context: LocalDataOperationContext,
    selection: LocalDataCaptureSelection
  ): Promise<LocalDataGenerationManifestV1 | null>;
}

/**
 * Narrow application-owned checkpoint port shared by the source and local store.
 * Implementations revalidate the current operation; beforePromotion additionally
 * requires capture permission. This is not a grant, token or commit certificate.
 */
export interface ILocalDataOperationAccess {
  readonly signal: globalThis.AbortSignal;
  checkpoint(): Promise<void>;
  beforePromotion(): Promise<void>;
}
