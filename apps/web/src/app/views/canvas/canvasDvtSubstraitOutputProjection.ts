/** Read a target's server-authorized SQL for the exact canonical document identity. */
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  TransformSqlProjectionRequestSchema,
  type TransformSqlProjectionResponse,
  type TransformSqlProjectionRequest,
  type PostgresPlanComparison,
} from '@dvt/contracts';
import type { CanvasTransformSqlQueryBinding } from '../../ports/canvasTransformSql';
import { CanvasTransformSqlQueryError } from '../../ports/canvasTransformSql';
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

export async function compareCanvasProjectionPlans(
  args: DvtSubstraitTransformOutputProjectionArgs,
  displayed: TransformSqlProjectionResponse
): Promise<PostgresPlanComparison> {
  const updated = await projectDvtSubstraitTransformOutputToPostgresSql({
    ...args,
    presentation: 'compare',
  });
  const readable = updated.presentation;
  if (readable?.status !== 'rewritten' || !readable.comparison)
    throw new CanvasTransformSqlQueryError();
  if (!sameProjection(updated, displayed)) throw new CanvasTransformSqlQueryError();
  return readable.comparison;
}

function sameProjection(
  a: TransformSqlProjectionResponse,
  b: TransformSqlProjectionResponse
): boolean {
  if (a.presentation?.status !== 'rewritten' || b.presentation?.status !== 'rewritten')
    return false;
  if (a.presentation.sql !== b.presentation.sql || a.sql !== b.sql) return false;
  return (
    a.draftRevision === b.draftRevision &&
    JSON.stringify(a.provenance) === JSON.stringify(b.provenance)
  );
}
