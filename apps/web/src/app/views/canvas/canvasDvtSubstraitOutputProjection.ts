/** Read a target's server-authorized SQL for the exact canonical document identity. */
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  TransformSqlProjectionRequestSchema,
  type TransformSqlProjectionResponse,
  type TransformSqlProjectionRequest,
  canvasPostgresPlanSubject,
  type CanvasPostgresPlanEvidence,
} from '@dvt/contracts';
import type {
  CanvasTransformSqlQueryBinding,
  ICanvasPostgresPlanPort,
} from '../../ports/canvasTransformSql';
import { CanvasTransformSqlQueryError } from '../../ports/canvasTransformSql';
import type { ICanvasExperimentPort } from '../../ports/canvasPostgresExperiment';
import { bindExperiments, type ExperimentActions } from './experiment/bindExperiments';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';

export type DvtSubstraitTransformOutputProjectionArgs = Readonly<{
  transformNode: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  codeProjection?: CanvasTransformSqlQueryBinding;
  relationId?: string;
  presentation?: TransformSqlProjectionRequest['presentation'];
}>;

export async function projectDvtSubstraitTransformOutputToPostgresSql(
  args: DvtSubstraitTransformOutputProjectionArgs
): Promise<TransformSqlProjectionResponse> {
  const binding = args.codeProjection;
  const authority = readDvtTransformAuthoringAuthority(args.transformNode);
  if (binding == null || authority == null) throw new CanvasTransformSqlQueryError();
  const request = TransformSqlProjectionRequestSchema.parse({
    canvasId: binding.canvasId,
    transformNodeId: args.transformNode.id,
    semanticPlanSha256: authority.semanticDocument.semanticPlan.sha256,
    ...(args.relationId === undefined ? {} : { relationId: args.relationId }),
    ...(args.presentation === undefined ? {} : { presentation: args.presentation }),
  });
  return binding.query.projectTransformSql(request);
}

export type CanvasPlanActions = Readonly<{
  experiments?: ExperimentActions | undefined;
  list(): Promise<readonly CanvasPostgresPlanEvidence[]>;
  record(requestId: string): Promise<CanvasPostgresPlanEvidence>;
}>;

export function bindCanvasPlans(
  port: ICanvasPostgresPlanPort | undefined,
  projection: TransformSqlProjectionResponse,
  experiments?: ICanvasExperimentPort
): CanvasPlanActions | undefined {
  if (!port) return undefined;
  const subject = canvasPostgresPlanSubject(projection);
  const expected =
    projection.provenance.literalModel?.connectionRef ??
    projection.provenance.sourceRefs[0]?.connectionRef;
  function verify(value: CanvasPostgresPlanEvidence) {
    if (expected && value.connectionRef.connectionId !== expected.connectionId)
      throw new CanvasTransformSqlQueryError();
    return value;
  }
  return {
    ...(experiments
      ? { experiments: bindExperiments(experiments, subject, projection.provenance) }
      : {}),
    list: async () => (await port.list(subject)).map(verify),
    record: async (requestId) => verify(await port.record({ ...subject, requestId })),
  };
}
