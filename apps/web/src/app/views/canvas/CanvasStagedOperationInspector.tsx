/** Route a selected staged operation to its specific property editor. */
import { useMemo, useState, type ReactElement } from 'react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import type { CanonicalNode } from '../../types/canonical';
import { CanvasStagedCompositionInspector } from './CanvasStagedCompositionInspector';
import type { CanvasStagedJoinBlocker } from './canvasStagedCompositionConfiguration';
import { CanvasStagedTransformInspector } from './CanvasStagedTransformInspector';
import {
  CanvasStagedUnaryOperationInspector,
  type ConfigurableStagedOperation,
} from './CanvasStagedUnaryOperationInspector';
import {
  readCanvasStagedCompositionSignature,
  deriveCanvasStagedCompositionState,
  type CanvasStagedOperation,
} from './canvasStagedOperation';
import { resolveCanvasRelationalOperationPresentation } from './canvasRelationalOperationPresentation';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import styles from './CanvasStagedOperationInspector.module.css';
import { CanvasStagedOperationInputs } from './CanvasStagedOperationInputs';
import { CanvasPendingJoinConfiguration } from './CanvasPendingJoinFieldPicker';
import type { CanvasStagedJoinFormula } from './canvasStagedJoinFormula';
import { decodeCanvasStagedOperation } from './canvasStagedOperationDocument';
import {
  CanvasStagedAnalysisProvider,
  type CanvasStagedAnalysisBinding,
} from './CanvasStagedAnalysisProvider';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { useCanvasPendingJoinDiagnostic } from './CanvasPendingJoinDiagnostics';

export function CanvasStagedOperationInspector({
  binding,
  staged,
  editingDocument,
  producerDocument,
  pendingFormula,
  transformNode,
  copy,
  onClose,
  onPendingChange,
  onUpdate,
  onReconfigure,
  onDisconnectInput,
}: Readonly<{
  binding: CanvasStagedAnalysisBinding;
  staged: CanvasStagedOperation;
  editingDocument?: SubstraitDocument | null;
  producerDocument: SubstraitDocument | null;
  pendingFormula?: CanvasStagedJoinFormula | null;
  transformNode: CanonicalNode;
  copy: CanvasRelationalTreeWorkbenchCopy;
  onClose: () => void;
  onPendingChange: (pending: boolean) => void;
  onUpdate: (
    update: Pick<CanvasStagedOperation, 'operation' | 'semanticDocument'>
  ) => void | boolean;
  onReconfigure?: () => boolean;
  onDisconnectInput?: (port: number) => void;
}>): JSX.Element {
  const editor = readCanvasStagedCompositionSignature(staged.operation).editor;
  const configured = useMemo(
    () => editingDocument ?? decodeCanvasStagedOperation(staged),
    [editingDocument, staged]
  );
  let content: ReactElement | null = null;
  if (editor === 'composition' && staged.semanticDocument != null && configured != null)
    content = (
      <CanvasStagedCompositionInspector
        staged={staged}
        document={configured}
        copy={copy}
        onChange={onUpdate}
        onPendingChange={onPendingChange}
        onClose={onClose}
        transformNode={transformNode}
      />
    );
  else if (editor === 'transform' && staged.semanticDocument != null && configured != null)
    content = (
      <CanvasStagedTransformInspector
        staged={staged}
        document={configured}
        transformNode={transformNode}
        onClose={onClose}
        onPendingChange={onPendingChange}
        onChange={(semanticDocument) => onUpdate({ operation: staged.operation, semanticDocument })}
      />
    );
  else if (editor === 'unary' && producerDocument != null)
    content = (
      <CanvasStagedUnaryOperationInspector
        operation={staged.operation as ConfigurableStagedOperation}
        staged={staged}
        editingDocument={configured}
        producerDocument={producerDocument}
        transformNode={transformNode}
        copy={copy}
        onClose={onClose}
        onPendingChange={onPendingChange}
        onChange={(semanticDocument) => onUpdate({ operation: staged.operation, semanticDocument })}
      />
    );
  return content == null ? (
    <CanvasStagedOperationProperties
      key={staged.id}
      staged={staged}
      copy={copy}
      pendingFormula={pendingFormula}
      onPendingChange={onPendingChange}
      onUpdate={onUpdate}
      onReconfigure={onReconfigure}
      onDisconnectInput={onDisconnectInput}
    />
  ) : (
    <CanvasStagedAnalysisProvider
      binding={binding}
      document={configured ?? producerDocument}
      scope={staged.id}
    >
      {content}
    </CanvasStagedAnalysisProvider>
  );
}

function pendingJoinRecovery(
  staged: CanvasStagedOperation,
  blocker: CanvasStagedJoinBlocker | undefined,
  copy: ReturnType<typeof resolveCanvasSemanticEditorCopy>
) {
  if (readCanvasStagedCompositionSignature(staged.operation).operator !== 'join') return null;
  const ready = deriveCanvasStagedCompositionState(staged) === 'ready';
  const retained = staged.configurationDocument != null;
  if (!retained && !ready) return null;
  const prompt = retained ? copy.joinRecovery.hint : copy.joinRecovery.initialHint;
  return {
    action: retained ? copy.joinRecovery.action : copy.joinRecovery.initialAction,
    hint: blocker == null ? prompt : copy.stagedAnalysis[blocker.reason],
    disabled: !ready || blocker != null,
  };
}

function CanvasStagedOperationProperties({
  staged,
  copy,
  pendingFormula,
  onPendingChange,
  onUpdate,
  onReconfigure,
  onDisconnectInput,
}: Readonly<{
  staged: CanvasStagedOperation;
  copy: CanvasRelationalTreeWorkbenchCopy;
  pendingFormula: CanvasStagedJoinFormula | null | undefined;
  onPendingChange: (pending: boolean) => void;
  onUpdate: Parameters<typeof CanvasStagedOperationInspector>[0]['onUpdate'];
  onReconfigure?: () => boolean;
  onDisconnectInput?: (port: number) => void;
}>): JSX.Element {
  const title = copy[resolveCanvasRelationalOperationPresentation(staged.operation).labelKey];
  const language = useApplicationLanguageStore((state) => state.language);
  const editorCopy = resolveCanvasSemanticEditorCopy(language);
  const [rejected, setRejected] = useState(false);
  const diagnostic = useCanvasPendingJoinDiagnostic(staged.id);
  const blocker = diagnostic?.blocker;
  const recovery = pendingJoinRecovery(staged, blocker, editorCopy);
  const fields = blocker?.inputFields;
  return (
    <aside data-slot="canvas-staged-operation-inspector" className={styles.inspector}>
      <p className={styles.eyebrow}>{copy.canvasNodeContextPropertiesLabel}</p>
      <header className={styles.heading}>
        <h2 className={styles.title}>{title}</h2>
        <Badge
          variant="outline"
          className={styles.pending}
          data-slot="canvas-staged-operation-status"
        >
          {copy.relationalTreePendingLabel}
        </Badge>
      </header>
      {recovery != null && onReconfigure != null ? (
        <div className={styles.recovery}>
          {fields != null || pendingFormula != null ? (
            <CanvasPendingJoinConfiguration
              action={recovery.action}
              fields={fields}
              formula={pendingFormula}
              copy={editorCopy}
              onCompareColumns={recovery.disabled ? undefined : () => setRejected(!onReconfigure())}
              onPendingChange={onPendingChange}
              onUpdate={onUpdate}
            />
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-xs"
              data-slot="canvas-staged-operation-reconfigure"
              disabled={recovery.disabled}
              onClick={() => setRejected(!onReconfigure())}
            >
              {recovery.action}
            </Button>
          )}
          {rejected ? (
            <p role="alert" className={styles.status}>
              {editorCopy.joinRecovery.failed}
            </p>
          ) : null}
        </div>
      ) : null}
      <CanvasStagedOperationInputs
        staged={staged}
        copy={copy}
        joinCopy={editorCopy.joinRecovery}
        summaries={blocker?.inputSummaries}
        onDisconnect={onDisconnectInput}
      />
      {recovery == null ? null : (
        <p
          id={diagnostic?.targetId}
          className={styles.recovery}
          tabIndex={-1}
          data-slot="canvas-staged-join-diagnostic"
        >
          {recovery.hint}
        </p>
      )}
    </aside>
  );
}
