/** Bind card Preview to its existing source or selected-relation query. */
import { useContext, type ContextType } from 'react';
import { CanvasOperationPreviewContext, type SampleSurface } from './canvasOperationSample';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import { resolveCanvasConnectedSourceDataSampleTarget } from './canvasSourceDataSample';

type Preview = NonNullable<ContextType<typeof CanvasOperationPreviewContext>>;
type Copy = ReturnType<typeof resolveCanvasSemanticEditorCopy>;

function unavailable(copy: Copy, reason?: string) {
  return {
    label: copy.previewAction,
    disabled: true,
    title: reason ?? copy.unavailable,
    disabledReason: reason,
    onExecute: () => undefined,
  };
}

function sourcePreview(context: Preview, node: CanvasRelationalTreeNode, id: string, copy: Copy) {
  const target = resolveCanvasConnectedSourceDataSampleTarget(
    node.sourceRef,
    node.displayName ?? copy.data
  );
  const fields = context.sourceOutputFieldsByRelationId?.get(id);
  const execute = context.onExecuteSource;
  if (!target || !execute) return unavailable(copy);
  if (!fields?.length) return unavailable(copy);
  const read = { ...target, nodeName: `READ · ${target.nodeName}` };
  return {
    label: copy.previewAction,
    disabled: false,
    disabledReason: undefined,
    title: copy.previewAction,
    onExecute: () => execute(`${context.nodeId}:${id}`, read, fields),
  };
}

function canPreview(context: Preview, id: string, surface: SampleSurface) {
  return (
    context.available &&
    !context.unavailableRelationIds?.has(id) &&
    hasSampleSurface(context, surface)
  );
}

function hasSampleSurface(context: Preview, surface: SampleSurface) {
  return surface === 'inspector' || (context.dataHost ?? context.onOpenData) != null;
}

function isSource(
  context: Preview,
  id: string,
  node: CanvasRelationalTreeNode,
  surface: SampleSurface
) {
  return (
    surface === 'drawer' &&
    node.operator === 'read' &&
    !context.connectedModelRelationIds?.includes(id)
  );
}

function operationPreview(context: Preview, id: string, copy: Copy, surface: SampleSurface) {
  if (!context.outputPlanRelationIds.has(id)) {
    return unavailable(
      copy,
      context.unapplied ? copy.operationPreviewUnapplied : copy.operationPreviewOutsideOutputPlan
    );
  }
  if (!canPreview(context, id, surface)) {
    return {
      ...unavailable(copy),
      title: context.unapplied ? copy.operationPreviewUnapplied : copy.unavailable,
    };
  }
  return {
    label: copy.previewAction,
    disabled: false,
    disabledReason: undefined,
    title: copy.previewAction,
    onExecute: () => context.execute(id, surface),
  };
}

export function useCanvasRelationalOperationExecution(
  node: CanvasRelationalTreeNode,
  surface: SampleSurface = 'drawer'
) {
  const context = useContext(CanvasOperationPreviewContext);
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  const id = node.relationId;
  if (id == null) return null;
  if (!context || node.operator === 'unsupported') return unavailable(copy);
  if (isSource(context, id, node, surface)) return sourcePreview(context, node, id, copy);
  return operationPreview(context, id, copy, surface);
}
