/** Bind card Preview to its existing source or selected-relation query. */
import { useContext, type ContextType } from 'react';
import { CanvasOperationPreviewContext } from './CanvasOperationDataPreview';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { resolveCanvasRelationalNodeCopy } from './canvasRelationalNodePresentation';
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

function canPreview(context: Preview, id: string) {
  if (context.unapplied) return false;
  if (context.unavailableRelationIds?.has(id)) return false;
  if (!context.query || context.semanticDigest == null) return false;
  if (context.canEditModel && !context.preparePreview) return false;
  return (context.dataHost ?? context.onOpenData) != null;
}

function operationPreview(context: Preview, id: string, label: string, copy: Copy) {
  if (!context.outputPlanRelationIds.has(id)) {
    return unavailable(
      copy,
      context.unapplied ? copy.operationPreviewUnapplied : copy.operationPreviewOutsideOutputPlan
    );
  }
  if (!canPreview(context, id)) {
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
    onExecute: () => context.execute(id, label),
  };
}

export function useCanvasRelationalOperationExecution(node: CanvasRelationalTreeNode) {
  const context = useContext(CanvasOperationPreviewContext);
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  const id = node.relationId;
  if (id == null) return null;
  if (!context || node.operator === 'unsupported') return unavailable(copy);
  if (node.operator === 'read' && !context.connectedModelRelationIds?.includes(id))
    return sourcePreview(context, node, id, copy);
  const { title } = resolveCanvasRelationalNodeCopy(node, resolveCanvasViewCopy(language));
  return operationPreview(context, id, title, copy);
}
