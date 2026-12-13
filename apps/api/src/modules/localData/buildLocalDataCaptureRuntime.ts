/**
 * Owned concern: bind the internal LOCAL command/query to existing protected infrastructure.
 * @baseline ADR-0058: Warehouse Source Import Rails
 * @decision Share one workspace runtime, current authorization, catalog and credential resolver.
 * @consequence Disabled LOCAL exposes no capability; no native handle or generic SQL is returned.
 * @version 1.0.0
 */
import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';

import type {
  IRemoteDatasetReader,
  LocalDataCaptureLimits,
  LocalDataCaptureRuntime,
} from '../../application/ports/localDataAcquisition.js';
import type { IWarehouseConnectionCatalog } from '../../application/ports/warehouseSourceImport.js';
import type { AuthorizeCommandScopeService } from '../../application/services/authorizeCommandScopeService.js';
import {
  CaptureLocalDatasetUseCase,
  LocalDataCaptureError,
} from '../../application/services/captureLocalDatasetUseCase.js';
import { PreviewLocalDataGenerationUseCase } from '../../application/services/previewLocalDataGenerationUseCase.js';
import { ReadLocalDataGenerationMetadataUseCase } from '../../application/services/readLocalDataGenerationMetadataUseCase.js';
import { validateLocalDataLimits } from '../../domain/localDataBatch.js';
import { DuckDbGenerationStore } from '../../infrastructure/duckdb/DuckDbGenerationStore.js';
import type { DuckDbLocalDataRuntime } from '../../infrastructure/duckdb/DuckDbLocalDataRuntime.js';
import { PostgresLocalDataCodecError } from '../../infrastructure/postgres/postgresLocalDataBatchCodec.js';
import { PostgresDatasetReadError } from '../../infrastructure/postgres/PostgresRemoteDatasetCursor.js';
import { PostgresRemoteDatasetReader } from '../../infrastructure/postgres/PostgresRemoteDatasetReader.js';
import type { LocalDataConfiguration } from '../../plugins/localDataEnv.js';

export type LocalDataCaptureConfiguration = Readonly<{
  limits: LocalDataCaptureLimits;
  batchRows: number;
  timeoutMs: number;
}>;
type Dependencies = Readonly<{
  configuration: LocalDataConfiguration;
  runtime: DuckDbLocalDataRuntime;
  authorizer: Pick<AuthorizeCommandScopeService, 'authorizeMany'>;
  catalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>;
  credentials: IPostgresCredentialBindingResolver;
  clock: () => Date;
  capture: LocalDataCaptureConfiguration;
}>;

function translateReadError(error: unknown): never {
  if (error instanceof PostgresLocalDataCodecError)
    throw new LocalDataCaptureError(
      error.code === 'UNSUPPORTED_POSTGRES_SCHEMA' ? 'UNSUPPORTED_SCHEMA' : 'INVALID_BATCH',
      { column: error.column }
    );
  if (error instanceof PostgresDatasetReadError && error.code === 'UNSUPPORTED_SOURCE')
    throw new LocalDataCaptureError('UNSUPPORTED_SOURCE');
  throw error;
}

function captureReader(credentials: IPostgresCredentialBindingResolver): IRemoteDatasetReader {
  const reader = new PostgresRemoteDatasetReader(credentials);
  return {
    withCursor: async (input, consume) => {
      try {
        return await reader.withCursor(input, consume);
      } catch (error) {
        return translateReadError(error);
      }
    },
  };
}

export function buildLocalDataCaptureRuntime(
  deps: Dependencies
): LocalDataCaptureRuntime | undefined {
  if (deps.configuration.kind === 'disabled') return undefined;
  const limits = validateLocalDataLimits(deps.capture.limits);
  const captureLocalDataset = new CaptureLocalDatasetUseCase({
    authorizer: deps.authorizer,
    catalog: deps.catalog,
    clock: deps.clock,
    reader: captureReader(deps.credentials),
    limits,
    batchRows: deps.capture.batchRows,
    timeoutMs: deps.capture.timeoutMs,
    createWriter: (scope, access, caps) =>
      new DuckDbGenerationStore(deps.runtime, scope, access, caps),
  });
  const readLocalDataGenerationMetadata = new ReadLocalDataGenerationMetadataUseCase({
    authorizer: deps.authorizer,
    clock: deps.clock,
    createReader: (scope, access) => ({
      listHeads: async () => {
        if (!(await deps.runtime.hasWorkspaceDatabase(scope))) return [];
        return new DuckDbGenerationStore(deps.runtime, scope, access, limits).listHeads();
      },
      readGeneration: async (datasetId, generationId) => {
        if (!(await deps.runtime.hasWorkspaceDatabase(scope))) return null;
        return new DuckDbGenerationStore(deps.runtime, scope, access, limits).readGeneration(
          datasetId,
          generationId
        );
      },
      readCapture: async (datasetId, captureId) => {
        if (!(await deps.runtime.hasWorkspaceDatabase(scope))) return null;
        return new DuckDbGenerationStore(deps.runtime, scope, access, limits).readCapture(
          datasetId,
          captureId
        );
      },
    }),
  });
  const previewLocalDataGeneration = new PreviewLocalDataGenerationUseCase({
    authorizer: deps.authorizer,
    clock: deps.clock,
    readPage: async (scope, access, page) => {
      if (!(await deps.runtime.hasWorkspaceDatabase(scope))) return null;
      return new DuckDbGenerationStore(deps.runtime, scope, access, limits).readPage(page);
    },
  });
  return Object.freeze({
    captureLocalDataset,
    readLocalDataGenerationMetadata,
    previewLocalDataGeneration,
  });
}
