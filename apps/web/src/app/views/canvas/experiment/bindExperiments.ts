/** Keep the execution command tied to the whole model and visible PostgreSQL connection. */
import type {
  CanvasPostgresPlanSubject,
  TransformSqlProjectionResponse,
  MeasureCanvasPostgresVariantsRequest,
  CanvasPostgresExperimentHistory,
} from '@dvt/contracts';
import {
  CanvasExperimentError,
  type ICanvasExperimentPort,
} from '../../../ports/canvasPostgresExperiment';

export type ExperimentIntent = Omit<MeasureCanvasPostgresVariantsRequest, 'subject'>;
export type ExperimentActions = Readonly<{
  list(): Promise<CanvasPostgresExperimentHistory>;
  measure(intent: ExperimentIntent): Promise<void>;
}>;

export function bindExperiments(
  port: ICanvasExperimentPort,
  input: CanvasPostgresPlanSubject,
  provenance: TransformSqlProjectionResponse['provenance']
): ExperimentActions | undefined {
  const { readableSqlSha256: _readable, relationId, ...subject } = input;
  const connection = provenance.sourceRefs[0]?.connectionRef;
  if (relationId || provenance.modelRefs?.length || connection?.provider !== 'postgres')
    return undefined;
  if (provenance.sourceRefs.length !== 2) return undefined;
  function verify(id: string): void {
    if (id !== connection?.connectionId) throw new CanvasExperimentError('stale');
  }
  return {
    async list() {
      const history = await port.list(subject);
      history.experiments.forEach((item) => verify(item.connectionRef.connectionId));
      return history;
    },
    async measure(intent) {
      const receipt = await port.measure({ ...intent, subject });
      verify(receipt.connectionRef.connectionId);
    },
  };
}
