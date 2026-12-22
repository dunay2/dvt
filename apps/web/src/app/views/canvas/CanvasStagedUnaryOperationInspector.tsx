/** Configure a staged unary operation without removing it from the graph. */
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { CanvasRelationalTreeOperatorForm } from './CanvasRelationalTreeOperatorForm';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { assignCanvasStagedRoot } from './canvasStagedOperationDocument';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { resolveCanvasRelationalOperationPresentation } from './canvasRelationalOperationPresentation';
import type { CanvasRelationalOperatorTool } from './relational-operator-form/OperatorTool';
import { useSelectedRelationTool } from './useSelectedRelationTool';
import { CanvasSelectedUnaryEditor } from './CanvasSelectedUnaryEditor';
import type { CanonicalNode } from '../../types/canonical';
import styles from './CanvasStagedOperationInspector.module.css';

export type ConfigurableStagedOperation = CanvasRelationalOperatorTool['id'];

export function CanvasStagedUnaryOperationInspector({
  operation,
  staged,
  editingDocument,
  producerDocument,
  transformNode,
  copy,
  onChange,
  onClose,
  onPendingChange,
}: Readonly<{
  operation: ConfigurableStagedOperation;
  staged: CanvasStagedOperation;
  editingDocument?: SubstraitDocument | null;
  producerDocument: SubstraitDocument | null;
  transformNode: CanonicalNode;
  copy: CanvasRelationalTreeWorkbenchCopy;
  onChange: (semanticDocument: CanvasStagedOperation['semanticDocument']) => void | boolean;
  onClose: () => void;
  onPendingChange: (pending: boolean) => void;
}>): JSX.Element | null {
  const configured = editingDocument;
  const document = configured ?? producerDocument;
  const targetRelationId = configured == null ? (staged.inputs[0] ?? null) : staged.id;
  if (document == null || targetRelationId == null) return null;
  const title = copy[resolveCanvasRelationalOperationPresentation(operation).labelKey];
  return (
    <>
      {configured != null ? (
        <CanvasSelectedUnaryEditor
          draft={document}
          operation={operation}
          relationId={staged.id}
          transformNode={transformNode}
          onClose={onClose}
          onPendingChange={onPendingChange}
          onChange={(next) => onChange(encodeDvtSubstraitSemanticDocument(next))}
        />
      ) : (
        <aside data-slot="canvas-staged-operation-inspector" className={styles.inspector}>
          <h2 className={styles.title}>{title}</h2>
          <StagedUnaryForm
            operation={operation}
            targetRelationId={targetRelationId}
            title={title}
            onChange={(next) =>
              onChange(encodeDvtSubstraitSemanticDocument(assignCanvasStagedRoot(next, staged.id)))
            }
            onClose={onClose}
            onPendingChange={onPendingChange}
          />
        </aside>
      )}
    </>
  );
}

export function StagedUnaryForm({
  operation,
  targetRelationId,
  title,
  onChange,
  onClose,
  onPendingChange,
}: Readonly<{
  operation: ConfigurableStagedOperation;
  targetRelationId: string;
  title: string;
  onChange: (next: SubstraitDocument) => void | boolean;
  onClose: () => void;
  onPendingChange?: (pending: boolean) => void;
}>): JSX.Element | null {
  const selected = useSelectedRelationTool(targetRelationId, operation, 'insert');
  const language = useApplicationLanguageStore((s) => s.language);
  const copy = resolveCanvasSemanticEditorCopy(language);
  if (!selected?.tool.enabled)
    return (
      <p role="status" className="text-sm">
        {selected?.tool.restriction
          ? copy.operatorRestrictions[selected.tool.restriction]
          : copy.connections.missingFields}
      </p>
    );
  return (
    <CanvasRelationalTreeOperatorForm
      tool={selected.tool}
      draft={selected.analysis.document!}
      title={title}
      targetRelationId={targetRelationId}
      inline
      onPendingChange={onPendingChange}
      onClose={onClose}
      onChange={onChange}
    />
  );
}
