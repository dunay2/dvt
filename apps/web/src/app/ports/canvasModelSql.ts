/** Model SQL authoring queries; Generate remains the existing Model draft command. */
import type {
  ModelSqlTarget,
  ModelSqlDiagnostic,
  ModelSqlContextResponse,
  ModelSqlCompilationRequest,
  ModelSqlCompilationResponse,
  TransformSqlDraftDataSampleRequest,
  TransformSqlDraftDataSampleResponse,
} from '@dvt/contracts';

export type ModelSqlFailure = 'unavailable' | 'stale' | 'denied' | 'contract';
export type ModelSqlFailureDetails = Readonly<{
  code: string;
  status: number | null;
  requestId?: string;
  sqlState?: string;
  input?: Readonly<{
    id: string;
    name: string;
    cause: 'source_connection' | 'source_columns' | 'model_publication';
  }>;
  diagnostics: readonly ModelSqlDiagnostic[];
}>;
export class CanvasModelSqlQueryError extends Error {
  constructor(
    readonly reason: ModelSqlFailure,
    readonly details?: ModelSqlFailureDetails
  ) {
    super(`Model SQL query failed: ${reason}`);
    this.name = 'CanvasModelSqlQueryError';
  }
}
export interface ICanvasModelSqlQueryPort {
  context(input: ModelSqlTarget, signal?: AbortSignal): Promise<ModelSqlContextResponse>;
  compile(
    input: ModelSqlCompilationRequest,
    signal?: AbortSignal
  ): Promise<ModelSqlCompilationResponse>;
  preview(
    input: TransformSqlDraftDataSampleRequest,
    signal?: AbortSignal
  ): Promise<TransformSqlDraftDataSampleResponse>;
}
