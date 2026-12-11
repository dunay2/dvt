/** Own bounded, revision-checked row queries independently of their visual entry point. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TransformDataSampleResponse } from '@dvt/contracts';
import {
  CanvasTransformDataSampleFullJoinError,
  CanvasTransformDataSampleInvalidTextError,
  CanvasTransformDataSampleOutsideOutputPlanError,
  type ICanvasTransformDataSampleQueryPort,
} from '../../ports/canvasDataSample';
import type { CanvasDraftLifecycle } from './canvasDraftLifecycle.types';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import {
  CanvasModelDataQueryError,
  queryCanvasModelDataSample,
  type ModelSampleExecution,
} from './canvasModelSampleRequest';

export { queryCanvasModelDataSample } from './canvasModelSampleRequest';

export type CanvasModelDataQueryOptions = Readonly<{
  canvasId: string;
  nodeId: string;
  semanticDigest: string | null;
  inputRevision?: string;
  relationId?: string;
  canEditModel: boolean;
  query?: ICanvasTransformDataSampleQueryPort;
  preparePreview?: CanvasDraftLifecycle['flushDraftForExecution'];
  copy: CanvasSemanticEditorCopy;
  blocked: boolean;
}>;

function previewFailureCopyKey(failure: unknown) {
  if (failure instanceof CanvasModelDataQueryError)
    return failure.reason === 'stale' ? 'staleHint' : 'saveFailed';
  if (failure instanceof CanvasTransformDataSampleOutsideOutputPlanError)
    return 'operationPreviewOutsideOutputPlan';
  if (failure instanceof CanvasTransformDataSampleFullJoinError) return 'operationPreviewFullJoin';
  if (failure instanceof CanvasTransformDataSampleInvalidTextError)
    return 'operationPreviewInvalidText';
  return 'failed';
}

type PreviewState = Readonly<{
  sample: TransformDataSampleResponse | null;
  loading: boolean;
  errorKey: ReturnType<typeof previewFailureCopyKey> | null;
}>;

const idlePreview: PreviewState = { sample: null, loading: false, errorKey: null };

function previewWhileLoading(previous: PreviewState, relationId?: string): PreviewState {
  return {
    sample: previous.sample?.relationId === relationId ? previous.sample : null,
    loading: true,
    errorKey: null,
  };
}

type PreviewRequest = Readonly<{ relationId?: string }>;

async function runPreviewRequest(
  options: ModelSampleExecution,
  isCurrent: () => boolean
): Promise<PreviewState> {
  try {
    const sample = await queryCanvasModelDataSample(options, isCurrent);
    return { ...idlePreview, sample };
  } catch (failure) {
    return { ...idlePreview, errorKey: previewFailureCopyKey(failure) };
  }
}

function canPreparePreview(
  blocked: boolean,
  canEdit: boolean,
  prepare?: CanvasDraftLifecycle['flushDraftForExecution']
): boolean {
  return !blocked && (!canEdit || prepare != null);
}

export function useCanvasModelDataQuery({
  canvasId,
  nodeId,
  semanticDigest,
  relationId,
  canEditModel,
  query,
  preparePreview,
  copy,
  blocked,
  inputRevision,
}: CanvasModelDataQueryOptions) {
  const [{ sample, loading, errorKey }, setPreview] = useState(idlePreview);
  const active = useRef<PreviewRequest | null>(null);
  const reset = useCallback(() => {
    active.current = null;
    setPreview(idlePreview);
  }, []);
  useEffect(() => reset(), [canvasId, nodeId, semanticDigest, inputRevision, blocked, reset]);
  useEffect(
    () => () => {
      active.current = null;
    },
    []
  );
  const available =
    query != null &&
    semanticDigest != null &&
    canPreparePreview(blocked, canEditModel, preparePreview);
  const load = useCallback(
    async (selectedRelationId = relationId) => {
      if (!available) return;
      if (active.current != null && active.current.relationId === selectedRelationId) return;
      const request = { relationId: selectedRelationId };
      active.current = request;
      const isCurrent = () => active.current === request;
      setPreview((previous) => previewWhileLoading(previous, selectedRelationId));
      const outcome = await runPreviewRequest(
        {
          canvasId,
          nodeId,
          semanticDigest,
          relationId: selectedRelationId,
          canEditModel,
          preparePreview,
          query,
        },
        isCurrent
      );
      if (!isCurrent()) return;
      active.current = null;
      setPreview(outcome);
    },
    [available, canEditModel, preparePreview, query, canvasId, nodeId, semanticDigest, relationId]
  );
  return {
    sample,
    loading,
    error: errorKey == null ? null : copy[errorKey],
    available,
    load,
    reset,
  };
}
