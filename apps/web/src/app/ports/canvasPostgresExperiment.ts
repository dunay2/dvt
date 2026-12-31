/** Bound Preview measurements are explicit commands, history is always read-only. */
import type {
  CanvasPostgresExperiment,
  CanvasPostgresExperimentHistory,
  CanvasPostgresExperimentSubject,
  MeasureCanvasPostgresVariantsRequest,
} from '@dvt/contracts';

export interface ICanvasExperimentPort {
  list(subject: CanvasPostgresExperimentSubject): Promise<CanvasPostgresExperimentHistory>;
  measure(request: MeasureCanvasPostgresVariantsRequest): Promise<CanvasPostgresExperiment>;
}
export type ExperimentFailure = 'denied' | 'stale' | 'unsupported' | 'artifact' | 'unavailable';
export class CanvasExperimentError extends Error {
  constructor(readonly reason: ExperimentFailure) {
    super(reason);
    this.name = 'CanvasExperimentError';
  }
}
