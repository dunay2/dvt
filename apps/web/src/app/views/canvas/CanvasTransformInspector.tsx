/**
 * Owned concern: present Transform properties and calculated SELECT outputs in their owning tabs.
 * @baseline ADR-0064: one visible Transform may own multiple canonical projection layers.
 * @decision Reuse the derived-output editor in Output; retain Window configuration in Properties.
 * @consequence Formula authoring has one entry point and shares the existing pending-edit guard.
 * @version 1.1.0
 */
import { useContext, useMemo, useState, type ReactNode } from 'react';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import type { CanonicalNode } from '../../types/canonical';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasRelationalTreeEditorFrame } from './CanvasRelationalTreeEditorFrame';
import type { CanvasRelationalOperatorTool } from './relational-operator-form/OperatorTool';
import { projectedWindow } from './canvasWindowBinding';
import {
  CanvasOperationExpressionHost,
  useCanvasInspectorEditing,
} from './canvasOperationInspectorPresentation';
import { CanvasRelationalExpressionTree } from './CanvasRelationalExpressionTree';
import { CanvasCalculatedRelationOutputs } from './CanvasCalculatedRelationOutputs';
import { CanvasRelationFields } from './CanvasRelationFields';
import { CanvasRelationalTreeOperatorForm } from './CanvasRelationalTreeOperatorForm';
import { useSelectedRelationTool } from './useSelectedRelationTool';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { useSelectedRelation } from './useSelectedRelation';
import { relationExpressionRefs } from './canvasRelationalTreeRelationProjection';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { usePendingRelationEdits } from './usePendingRelationEdits';
import { CanvasRelationAnalysisContext } from './CanvasRelationAnalysisContext';
import { readCanvasTransformDependencyModel } from './canvasTransformDependencyModel';

function WindowAction({
  tool,
  edit,
  output,
}: Readonly<{
  tool: CanvasRelationalOperatorTool;
  edit?: () => void;
  output?: boolean;
}>) {
  const navigation = useContext(CanvasOperationExpressionHost);
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  const label = resolveCanvasViewCopy(language).operationWindowLabel;
  const name = tool.alias ?? tool.windowFunction ?? label;
  if (tool.restriction)
    return (
      <p data-slot="canvas-operation-restriction" className="p-3 text-xs text-(--text-muted)">
        {name} · {copy.operatorRestrictions[tool.restriction]}
      </p>
    );
  if (!edit || !tool.enabled) return null;
  return (
    <button
      type="button"
      className="rounded px-2 py-1.5 text-xs text-(--status-info) hover:bg-(--surface-selected)"
      data-slot={output ? 'canvas-edit-window-output' : 'canvas-edit-window-properties'}
      aria-label={output ? `${copy.edit} ${name}` : undefined}
      onClick={() => {
        edit();
        navigation?.openProperties();
      }}
    >
      {copy.edit} · {output ? name : label}
    </button>
  );
}

function useTransformPresentation(relationId: string) {
  const selected = useSelectedRelation(relationId);
  const analysis = useContext(CanvasRelationAnalysisContext);
  const hasExpression = useMemo(() => {
    if (selected == null) return false;
    if (relationExpressionRefs(selected.relation).length > 0) return true;
    return (
      selected.relation.relType.case === 'project' &&
      analysis != null &&
      readCanvasTransformDependencyModel(selected, (id) =>
        analysis.session.locate(id, analysis.revision)
      ).definitions.length > 0
    );
  }, [analysis, selected]);
  const isWindow = selected != null && projectedWindow(selected.relation) != null;
  const window = useSelectedRelationTool(isWindow ? relationId : null, 'window', 'edit');
  return { hasExpression, isWindow, window };
}

type WindowEditor = NonNullable<ReturnType<typeof useSelectedRelationTool>>;

function WindowProperties({
  window,
  open,
  relationId,
  onChange,
  onClose,
  edit,
  onPendingChange,
}: Readonly<{
  window: WindowEditor;
  open: boolean;
  relationId: string;
  onChange?: (document: SubstraitDocument) => void | boolean;
  onClose: () => void;
  edit?: () => void;
  onPendingChange?: (pending: boolean) => void;
}>) {
  const language = useApplicationLanguageStore((state) => state.language);
  if (!onChange) return <WindowAction tool={window.tool} />;
  if (!open || !window.tool.enabled) return <WindowAction tool={window.tool} edit={edit} />;
  return (
    <CanvasRelationalTreeOperatorForm
      tool={window.tool}
      draft={window.analysis.document!}
      targetRelationId={relationId}
      title={resolveCanvasViewCopy(language).operationWindowLabel}
      inline
      onChange={onChange}
      onClose={onClose}
      onPendingChange={onPendingChange}
    />
  );
}

function useTransformEditing(relationId: string, enabled: boolean, staged: boolean) {
  const [editingWindow, setEditingWindow] = useState(false);
  const [outputEditing, setOutputEditing] = useCanvasInspectorEditing(relationId);
  const editing = enabled && (staged || outputEditing);
  const beginWindow = enabled
    ? () => {
        setOutputEditing(true);
        setEditingWindow(true);
      }
    : undefined;

  return {
    editing,
    beginWindow,
    windowOpen: editing && editingWindow,
    closeWindow: () => setEditingWindow(false),
    begin: enabled ? () => setOutputEditing(true) : undefined,
  };
}

export function CanvasTransformInspector({
  relationId,
  transformNode,
  draft,
  onChange,
  onClose,
  onPendingChange,
  sqlOutput,
}: Readonly<{
  relationId: string;
  transformNode: CanonicalNode;
  draft?: SubstraitDocument;
  onChange?: (document: SubstraitDocument) => void | boolean;
  onClose: () => void;
  onPendingChange?: (pending: boolean) => void;
  sqlOutput?: ReactNode;
}>): JSX.Element {
  const [setWindowPending, setOutputsPending] = usePendingRelationEdits(onPendingChange);
  const { hasExpression, isWindow, window } = useTransformPresentation(relationId);
  const edit = useTransformEditing(relationId, onChange != null, draft != null);
  return (
    <CanvasRelationalTreeEditorFrame
      operation={isWindow ? 'window' : 'field_transform'}
      relationId={relationId}
      onClose={onClose}
      dataSlot="canvas-transform-inspector"
      initialTab={isWindow ? 'properties' : 'output'}
      hasExpression={hasExpression}
      editing={edit.editing}
      onEdit={edit.begin}
      output={
        <>
          {window ? <WindowAction tool={window.tool} edit={edit.beginWindow} output /> : null}
          {onChange == null ? (
            <CanvasRelationFields relationId={relationId} />
          ) : (
            <CanvasCalculatedRelationOutputs
              key={relationId}
              relationId={relationId}
              onChange={onChange}
              managedFieldId={window?.tool.windowFieldId}
              onPendingChange={setOutputsPending}
            />
          )}
        </>
      }
      sqlOutput={sqlOutput}
    >
      {hasExpression ? (
        <CanvasRelationalExpressionTree
          transformNode={transformNode}
          draft={draft}
          relationId={relationId}
        />
      ) : null}
      {window ? (
        <WindowProperties
          window={window}
          relationId={relationId}
          open={edit.windowOpen}
          edit={edit.beginWindow}
          onChange={onChange}
          onClose={edit.closeWindow}
          onPendingChange={setWindowPending}
        />
      ) : null}
    </CanvasRelationalTreeEditorFrame>
  );
}
