/** Own inline edit activation, validation and commit for Source Overview metadata. */
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  hasCanvasInspectorNodeDraftChanges,
  validateCanvasInspectorNodeDraft,
} from './canvasInspectorAuthoringModel';
import type { CanvasInspectorAuthoringContract } from './canvasInspectorAuthoring.types';
import type { CanvasNodeWorkbenchDraftController } from './useCanvasNodeWorkbenchDraftController';

export type SourceOverviewEditableField = 'name' | 'tags' | 'description';

export type SourceOverviewDraftProps = Readonly<{
  node: CanonicalNode;
  nodes: readonly CanonicalNode[];
  edges: readonly CanonicalEdge[];
  authoring: CanvasInspectorAuthoringContract;
  draftController: CanvasNodeWorkbenchDraftController;
}>;

export function useSourceOverviewDraft({
  node,
  nodes,
  edges,
  authoring,
  draftController,
}: SourceOverviewDraftProps) {
  const [editingField, setEditingField] = useState<SourceOverviewEditableField | null>(null);
  const skipNextBlurCommit = useRef(false);
  const draft = draftController.draft;
  const errors = useMemo(
    () =>
      validateCanvasInspectorNodeDraft(draft, {
        node,
        nodes,
        edges,
        workspaceScope: authoring.workspaceScope,
      }),
    [authoring.workspaceScope, draft, edges, node, nodes]
  );

  const commitCurrentDraft = (): void => {
    if (skipNextBlurCommit.current) {
      skipNextBlurCommit.current = false;
      return;
    }
    if (!authoring.canEditNode) {
      setEditingField(null);
      return;
    }
    if (!hasCanvasInspectorNodeDraftChanges(node, draft)) {
      setEditingField(null);
      return;
    }
    if (Object.keys(errors).length > 0) return;
    authoring.onApplyNodeDraft(draft);
    draftController.onDraftSubmitted(draft);
    setEditingField(null);
  };

  const cancelFieldEdit = (field: SourceOverviewEditableField): void => {
    skipNextBlurCommit.current = true;
    if (field === 'name') {
      draftController.onDraftChange((current) => ({ ...current, name: node.name }));
    } else if (field === 'description') {
      draftController.onDraftChange((current) => ({
        ...current,
        description: node.description ?? '',
      }));
    } else {
      draftController.onResetDraft();
    }
    setEditingField(null);
  };

  const handleKeyDown = (
    event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    field: SourceOverviewEditableField
  ): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelFieldEdit(field);
      event.currentTarget.blur();
      return;
    }
    if (event.key === 'Enter' && field !== 'description') {
      event.preventDefault();
      event.currentTarget.blur();
    }
  };

  return {
    editingField,
    setEditingField,
    errors,
    commitCurrentDraft,
    handleKeyDown,
  };
}
