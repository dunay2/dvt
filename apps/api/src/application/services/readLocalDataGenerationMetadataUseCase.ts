/**
 * Owned concern: authorize one exact, row-free LOCAL generation lookup.
 * @baseline ADR-0058: Warehouse Source Import Rails
 * @decision Revalidate current workspace access before storage and before publishing its result.
 * @consequence IDs never grant access; storage errors cannot become absence or expose native paths.
 * @version 1.0.0
 */
import {
  LocalDataCaptureSelectionV1Schema,
  LocalDataGenerationSelectionV1Schema,
  LocalDataDatasetHeadsV1Schema,
  matchesLocalDataGenerationSelectionV1,
  LocalDataGenerationManifestV1Schema,
  type DataAccessSelection,
  type LocalDataGenerationManifestV1,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';

import type {
  ILocalDataGenerationReader,
  ILocalDataOperationAccess,
  LocalDataOperationContext,
  LocalDataCaptureSelection,
} from '../ports/localDataPlane.js';

import type { AuthorizeCommandScopeService } from './authorizeCommandScopeService.js';
import { LocalDataAuthorizationError } from './localDataAuthorizationLease.js';
import { LocalDataReadError, openLocalDataViewAccess } from './localDataReadAccess.js';

export { LocalDataReadError } from './localDataReadAccess.js';

type GenerationMetadataReader = {
  readGeneration(
    datasetId: string,
    generationId: string
  ): Promise<LocalDataGenerationManifestV1 | null>;
  readCapture(datasetId: string, captureId: string): Promise<LocalDataGenerationManifestV1 | null>;
  listHeads(): Promise<readonly LocalDataGenerationManifestV1[]>;
};

type Dependencies = Readonly<{
  authorizer: Pick<AuthorizeCommandScopeService, 'authorizeMany'>;
  clock: () => Date;
  createReader: (
    scope: WorkspaceGraphDraftScope,
    access: ILocalDataOperationAccess
  ) => GenerationMetadataReader;
}>;

export class ReadLocalDataGenerationMetadataUseCase implements ILocalDataGenerationReader {
  public constructor(private readonly deps: Dependencies) {}

  public listHeads(
    context: LocalDataOperationContext
  ): Promise<readonly LocalDataGenerationManifestV1[]> {
    return this.withAuthorizedReader(context, async (reader) =>
      LocalDataDatasetHeadsV1Schema.parse(await reader.listHeads())
    );
  }

  public async readGeneration(
    context: LocalDataOperationContext,
    input: Extract<DataAccessSelection, { mode: 'local' }>
  ): Promise<LocalDataGenerationManifestV1 | null> {
    const parsedSelection = LocalDataGenerationSelectionV1Schema.safeParse(input);
    if (!parsedSelection.success) throw new LocalDataReadError('INVALID_INPUT');
    const selection = Object.freeze(parsedSelection.data);
    return this.read(
      context,
      (reader) => reader.readGeneration(selection.localDatasetId, selection.generationId),
      (manifest) => matchesLocalDataGenerationSelectionV1(selection, manifest)
    );
  }

  public async readCapture(
    context: LocalDataOperationContext,
    input: LocalDataCaptureSelection
  ): Promise<LocalDataGenerationManifestV1 | null> {
    const parsedSelection = LocalDataCaptureSelectionV1Schema.safeParse(input);
    if (!parsedSelection.success) throw new LocalDataReadError('INVALID_INPUT');
    const selection = Object.freeze(parsedSelection.data);
    return this.read(
      context,
      (reader) => reader.readCapture(selection.localDatasetId, selection.captureId),
      (manifest) =>
        manifest.localDatasetId === selection.localDatasetId &&
        manifest.captureId === selection.captureId
    );
  }

  private read(
    context: LocalDataOperationContext,
    lookup: (reader: GenerationMetadataReader) => Promise<LocalDataGenerationManifestV1 | null>,
    matches: (manifest: LocalDataGenerationManifestV1) => boolean
  ): Promise<LocalDataGenerationManifestV1 | null> {
    return this.withAuthorizedReader(context, async (reader) => {
      const borrowed = await lookup(reader);
      // Own the boundary value before authorization callbacks can mutate a borrowed object.
      const manifest =
        borrowed === null ? null : LocalDataGenerationManifestV1Schema.parse(borrowed);
      if (manifest !== null && !matches(manifest)) {
        throw new LocalDataReadError('GENERATION_MISMATCH');
      }
      return manifest;
    });
  }

  private async withAuthorizedReader<T>(
    context: LocalDataOperationContext,
    read: (reader: GenerationMetadataReader) => Promise<T>
  ): Promise<T> {
    const { scope, lease } = await openLocalDataViewAccess(context, this.deps);
    try {
      const result = await read(this.deps.createReader(scope, lease));
      await lease.checkpoint();
      return result;
    } catch (error) {
      if (error instanceof LocalDataReadError || error instanceof LocalDataAuthorizationError)
        throw error;
      throw new LocalDataReadError('READ_FAILED');
    } finally {
      lease.close();
    }
  }
}
