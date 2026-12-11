/** Run one protected preview against a verified saved model revision. */
import {
  TRANSFORM_DATA_SAMPLE_DEFAULT_LIMIT,
  TransformDataSampleRequestSchema,
  type TransformDataSampleRequest,
  type TransformDataSampleResponse,
} from '@dvt/contracts';
import {
  CanvasTransformDataSampleQueryError,
  type ICanvasTransformDataSampleQueryPort,
} from '../../ports/canvasDataSample';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasModelPreviewPreparation } from './canvasDraftLifecycle.types';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import { resolveCanvasDbtModelSignature } from './canvasDbtModelReference';

export class CanvasModelDataQueryError extends CanvasTransformDataSampleQueryError {
  constructor(readonly reason: 'save-failed' | 'stale') {
    super();
  }
}

export type ModelSampleExecution = Readonly<{
  canvasId: string;
  nodeId: string;
  relationId?: string;
  canEditModel: boolean;
  preparePreview?: CanvasModelPreviewPreparation;
  semanticDigest: string;
  query: ICanvasTransformDataSampleQueryPort;
}>;

async function ensureSavedSampleRevision({
  nodeId,
  semanticDigest,
  preparePreview,
}: ModelSampleExecution): Promise<void> {
  if (preparePreview == null) throw new CanvasModelDataQueryError('save-failed');
  const saved = await preparePreview();
  if (!saved.ok) throw new CanvasModelDataQueryError('save-failed');
  const node = saved.canonicalNodes.find((candidate) => candidate.id === nodeId);
  requireCurrentPreview(sampleModelDigest(node) === semanticDigest);
}

function sampleModelDigest(node: CanonicalNode | undefined): string | undefined {
  if (node == null) return undefined;
  const dbt = resolveCanvasDbtModelSignature(node);
  if (dbt != null) return dbt.document.sidecar.semanticPlanSha256;
  return readDvtTransformAuthoringAuthority(node)?.semanticDocument.semanticPlan.sha256;
}

function requireCurrentPreview(current: boolean): void {
  if (!current) throw new CanvasModelDataQueryError('stale');
}

function matchesSampleRequest(
  sample: TransformDataSampleResponse,
  request: TransformDataSampleRequest
): boolean {
  if (sample.canvasId !== request.canvasId) return false;
  if (sample.transformNodeId !== request.transformNodeId) return false;
  if (sample.relationId !== request.relationId) return false;
  return sample.semanticPlanSha256 === request.semanticPlanSha256;
}

/** Shared lifecycle for whole-Model and selected-relation samples, independent of presentation. */
export async function queryCanvasModelDataSample(
  options: ModelSampleExecution,
  isCurrent: () => boolean
): Promise<TransformDataSampleResponse> {
  const { canvasId, nodeId, relationId, semanticDigest, canEditModel, query } = options;
  const request = TransformDataSampleRequestSchema.parse({
    canvasId,
    transformNodeId: nodeId,
    limit: TRANSFORM_DATA_SAMPLE_DEFAULT_LIMIT,
    semanticPlanSha256: semanticDigest,
    relationId,
  });
  requireCurrentPreview(isCurrent());
  if (canEditModel) await ensureSavedSampleRevision(options);
  requireCurrentPreview(isCurrent());
  const sample = await query.previewTransformRows(request);
  requireCurrentPreview(isCurrent() && matchesSampleRequest(sample, request));
  return sample;
}
