/** Owned concern: authorize and preview a fixed LOCAL generation without querying its source. */
import type { WorkspaceGraphDraftScope } from '@dvt/contracts';

import {
  isLocalDataPageSelection,
  type ILocalDataGenerationPreview,
  type ILocalDataOperationAccess,
  type LocalDataGenerationPage,
  type LocalDataOperationContext,
  type LocalDataPageSelection,
} from '../ports/localDataPlane.js';

import { LocalDataReadError, openLocalDataViewAccess } from './localDataReadAccess.js';

type Dependencies = Parameters<typeof openLocalDataViewAccess>[1] &
  Readonly<{
    readPage: (
      scope: WorkspaceGraphDraftScope,
      access: ILocalDataOperationAccess,
      page: LocalDataPageSelection
    ) => Promise<LocalDataGenerationPage | null>;
  }>;

export class PreviewLocalDataGenerationUseCase implements ILocalDataGenerationPreview {
  public constructor(private readonly dependencies: Dependencies) {}

  public async readPage(
    context: LocalDataOperationContext,
    input: LocalDataPageSelection,
    callerSignal?: globalThis.AbortSignal
  ): Promise<LocalDataGenerationPage | null> {
    if (!isLocalDataPageSelection(input)) throw new LocalDataReadError('INVALID_INPUT');
    const page = { ...input };
    callerSignal?.throwIfAborted();
    const { scope, lease } = await openLocalDataViewAccess(context, this.dependencies);
    const signal =
      callerSignal === undefined
        ? lease.signal
        : globalThis.AbortSignal.any([callerSignal, lease.signal]);
    try {
      signal.throwIfAborted();
      const result = await this.dependencies.readPage(
        scope,
        {
          signal,
          checkpoint: () => lease.checkpoint(),
          beforePromotion: () => lease.beforePromotion(),
        },
        page
      );
      await lease.checkpoint();
      signal.throwIfAborted();
      return result;
    } finally {
      lease.close();
    }
  }
}
