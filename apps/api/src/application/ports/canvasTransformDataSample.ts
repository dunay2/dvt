/** Owned concern: define the application boundary for bounded Transform row sampling. */
import type { TransformDataSampleResponse, WarehouseConnectionType } from '@dvt/contracts';

export type CanvasTransformDataSampleProbeInput = Readonly<{
  type: WarehouseConnectionType;
  database: string;
  credentialRef: string;
  sql: string;
  limit: number;
  orderBy?: readonly Readonly<{
    name: string;
    direction: 'ASC' | 'DESC';
    nulls: 'FIRST' | 'LAST';
  }>[];
}>;

export type CanvasTransformDataSampleProbeResult = Pick<
  TransformDataSampleResponse,
  'columns' | 'rows' | 'truncated'
> &
  Readonly<{
    queriedAt: string;
    navigation: TransformDataSampleResponse['provenance']['navigation'];
  }>;

export interface ICanvasTransformDataSampleProbe {
  previewTransformRows(
    input: CanvasTransformDataSampleProbeInput
  ): Promise<CanvasTransformDataSampleProbeResult>;
}

export type CanvasTransformDataSampleFailureReason =
  | 'selection_unavailable'
  | 'canvas_changed'
  | 'relation_outside_output_plan'
  | 'connection_mismatch'
  | 'projection_unsupported'
  | 'full_join_predicate_unsupported'
  | 'invalid_text_representation'
  | 'query_failed';

export class CanvasTransformDataSampleUnavailableError extends Error {
  public readonly sqlState?: string;

  public constructor(
    readonly reason: CanvasTransformDataSampleFailureReason,
    options?: ErrorOptions & { readonly sqlState?: string }
  ) {
    super(`Canvas Transform data sample is unavailable: ${reason}`, options);
    this.name = 'CanvasTransformDataSampleUnavailableError';
    const sqlState = options?.sqlState;
    if (sqlState !== undefined && /^[0-9A-Z]{5}$/.test(sqlState)) this.sqlState = sqlState;
  }
}
