/** User intents for an authorized LOCAL workspace. */
import type {
  LocalDataCaptureCommandV1,
  LocalDataCaptureReceiptV1,
  LocalDataGenerationManifestV1,
  LocalDataPreviewPageRequestV1,
  LocalDataPreviewPageV1,
} from '@dvt/contracts';

export type LocalDataFailure =
  | 'source-read'
  | 'transport'
  | 'storage'
  | 'relation'
  | 'schema'
  | 'values'
  | 'denied'
  | 'not-found'
  | 'budget'
  | 'stale'
  | 'capture-failed'
  | 'unavailable';

export class LocalDataQueryError extends Error {
  constructor(
    readonly reason: LocalDataFailure,
    readonly column?: string
  ) {
    super(reason);
    this.name = 'LocalDataQueryError';
  }
}

export interface ILocalDataPort {
  list(signal?: AbortSignal): Promise<readonly LocalDataGenerationManifestV1[]>;
  capture(
    command: LocalDataCaptureCommandV1,
    signal?: AbortSignal
  ): Promise<LocalDataCaptureReceiptV1>;
  findCapture(
    command: Pick<LocalDataCaptureCommandV1, 'captureId' | 'localDatasetId'>,
    signal?: AbortSignal
  ): Promise<LocalDataGenerationManifestV1>;
  preview(
    selection: LocalDataPreviewPageRequestV1,
    signal?: AbortSignal
  ): Promise<LocalDataPreviewPageV1>;
}
