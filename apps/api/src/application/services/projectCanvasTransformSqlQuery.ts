/** Return authorized SQL and exact revision provenance without probing rows or publishing artifacts. */
import {
  TransformSqlProjectionRequestSchema,
  TransformSqlProjectionResponseSchema,
  type TransformSqlPresentation,
  type TransformSqlProjectionRequest,
  type TransformSqlProjectionResponse,
} from '@dvt/contracts';

import type { AuthorizedExecutionContext } from '../ports/authContract.js';

import type { ProjectCanvasSqlPresentation } from './projectCanvasSqlPresentation.js';
import type { ResolveCanvasTransformProjection } from './resolveCanvasTransformProjection.js';

type ResolvedProjection = Awaited<ReturnType<ResolveCanvasTransformProjection['execute']>>;

export class ProjectCanvasTransformSqlQuery {
  public constructor(
    private readonly deps: Readonly<{
      projection: Pick<ResolveCanvasTransformProjection, 'execute'>;
      presentation: Pick<ProjectCanvasSqlPresentation, 'execute'>;
    }>
  ) {}

  public async execute(
    input: TransformSqlProjectionRequest,
    context: AuthorizedExecutionContext
  ): Promise<TransformSqlProjectionResponse> {
    const request = TransformSqlProjectionRequestSchema.parse(input);
    const resolved = await this.deps.projection.execute(request, context);
    const result = describeCanvasTransformSql(request, resolved);
    if (request.presentation === undefined) return result;
    return TransformSqlProjectionResponseSchema.parse({
      ...result,
      presentation: await this.present(
        resolved,
        context,
        result.provenance.literalModel !== undefined,
        request.presentation
      ),
    });
  }

  private async present(
    { scope, closure, projection }: ResolvedProjection,
    context: AuthorizedExecutionContext,
    literalModel: boolean,
    mode: NonNullable<TransformSqlProjectionRequest['presentation']>
  ): Promise<TransformSqlPresentation> {
    if (literalModel) return { status: 'unchanged', sql: projection.sql, steps: [] };
    return this.deps.presentation.execute(
      {
        scope,
        connectionRef: closure.connectionRef,
        ast: projection.ast,
        sql: projection.sql,
        ...(mode === 'compare' ? { comparePlans: true } : {}),
        generatedFromSubstrait: closure.externalProducers.size === 0,
      },
      context
    );
  }
}

export function describeCanvasTransformSql(
  request: TransformSqlProjectionRequest,
  resolved: ResolvedProjection
): TransformSqlProjectionResponse {
  const { draftRevision, closure, projection } = resolved;
  const { canvasId, transformNodeId, relationId } = request;
  const literalModel = closure.literalConnections?.has(closure.transform.id) === true;
  return TransformSqlProjectionResponseSchema.parse({
    schemaVersion: 'canvas-transform-sql-projection.v1',
    canvasId,
    transformNodeId,
    ...(relationId === undefined ? {} : { relationId }),
    draftRevision,
    semanticPlanSha256: closure.semanticDocument.semanticPlan.sha256,
    sql: projection.sql,
    provenance: {
      sourceRefs: projection.sourceRefs,
      ...(literalModel
        ? {
            literalModel: {
              connectionRef: closure.connectionRef,
              semanticPlanSha256: closure.semanticDocument.semanticPlan.sha256,
            },
          }
        : {}),
      ...(closure.externalProducers.size === 0
        ? {}
        : {
            modelRefs: [...closure.externalProducers.values()].map(
              (producer) => producer.provenance
            ),
          }),
    },
  });
}
