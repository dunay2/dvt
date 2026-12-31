/** Present a confirmed insertion for an exact edge of this model. */
import {
  useInsertionRequest,
  useInsertionDialog,
  type InsertionIntent,
} from './useCanvasInsertionIntent';
import type { CanvasStagedAnalysisBinding } from './CanvasStagedAnalysisProvider';
import { CanvasOutputInsertion } from './CanvasOutputInsertion';
import { canConfigureInsertion } from './canvasOutputConfiguration';
import { selectedUnaryToolIds } from './canvasSelectedRelationTools';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui/dialog';
import { Button } from '../../components/ui/button';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';
import { resolveCanvasRelationalOperationPresentation } from './canvasRelationalOperationPresentation';
import { resolveCanvasRelationalNodeCopy } from './canvasRelationalNodePresentation';
import { flattenCanvasRelationalTree } from './canvasRelationalTreeWorkbenchModel';
import { CanvasConnectionIntent } from './canvasConnectionIntent';
import type { CanvasStagedOperationKind } from './canvasStagedOperation';
import { CanvasExcludedOperations } from './CanvasExcludedOperations';

type Model = ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
type Props = Readonly<{
  model: Model;
  analysisBinding: CanvasStagedAnalysisBinding;
  copy: CanvasRelationalTreeWorkbenchCopy;
  enabled: boolean;
  openInspector: () => void;
  host?: HTMLElement | null;
}>;
const insertionOptions = [...selectedUnaryToolIds, 'field_transform'] as const;

function connectionName(id: string | null, { model, copy }: Props) {
  if (id == null) return copy.relationalTreeOutputLabel;
  const root = model.projection?.root;
  const node = root && flattenCanvasRelationalTree(root).find((item) => item.relationId === id);
  if (node) return resolveCanvasRelationalNodeCopy(node, copy).title;
  const op = model.session.staged.operations.find((item) => item.id === id);
  return op ? copy[resolveCanvasRelationalOperationPresentation(op.operation).labelKey] : id;
}

export function CanvasConnectionInsertion({
  children,
  ...props
}: Props & Readonly<{ children: ReactNode }>) {
  const { request, intent, undo, close } = useInsertionRequest(props);
  const language = useApplicationLanguageStore((s) => s.language);
  const labels = resolveCanvasSemanticEditorCopy(language).connections;
  const action =
    props.enabled && undo ? (
      <Button size="sm" variant="ghost" data-slot="canvas-insert-undo" onClick={undo}>
        {labels.undo}
      </Button>
    ) : null;
  return (
    <CanvasConnectionIntent.Provider value={props.enabled ? request : null}>
      {children}
      {props.host ? createPortal(action, props.host) : action}
      <CanvasExcludedOperations {...props} />
      {intent && <InsertionDialog {...props} intent={intent} close={close} />}
    </CanvasConnectionIntent.Provider>
  );
}

type DialogProps = Props & Readonly<{ intent: InsertionIntent; close: () => void }>;
function InsertionDialog(props: DialogProps) {
  const { intent, close, copy } = props;
  const state = useInsertionDialog(props);
  const { kind, setKind, output } = state;
  const language = useApplicationLanguageStore((s) => s.language);
  const labels = resolveCanvasSemanticEditorCopy(language).connections;
  const options = insertionOptions.filter((option) => canConfigureInsertion(option, intent.edge));
  const title = copy[resolveCanvasRelationalOperationPresentation(kind).labelKey];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent data-slot="canvas-insert-confirm" className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>{labels.insert}</DialogTitle>
        <DialogDescription>
          {connectionName(intent.edge.producer, props)} → {title} →{' '}
          {connectionName(intent.edge.consumer, props)}
          {output ? null : ' · ' + (intent.edge.port + 1)}
        </DialogDescription>
        {!intent.held && (
          <select
            aria-label={labels.insert}
            value={kind}
            onChange={(event) => setKind(event.target.value as CanvasStagedOperationKind)}
            className="rounded border bg-(--surface-panel) p-2 text-sm"
          >
            {options.map((option) => (
              <option key={option} value={option}>
                {copy[resolveCanvasRelationalOperationPresentation(option).labelKey]}
              </option>
            ))}
          </select>
        )}
        {!output && <p className="text-xs text-(--text-muted)">{labels.outputOnly}</p>}
        <InsertionActions options={props} state={state} title={title} />
      </DialogContent>
    </Dialog>
  );
}

function InsertionActions({
  options,
  state,
  title,
}: Readonly<{
  options: DialogProps;
  state: ReturnType<typeof useInsertionDialog>;
  title: string;
}>) {
  const { model, analysisBinding, intent, close } = options;
  const { kind, failed, stale, accept } = state;
  const language = useApplicationLanguageStore((s) => s.language);
  const labels = resolveCanvasSemanticEditorCopy(language).connections;
  const rejected = failed || stale;
  if (!rejected && canConfigureInsertion(kind, intent.edge)) {
    return (
      <CanvasOutputInsertion
        key={kind}
        model={model}
        binding={analysisBinding}
        edge={intent.edge}
        title={title}
        kind={kind}
        onChange={accept}
        onClose={close}
      />
    );
  }
  return (
    <>
      <p role="alert">{labels.rejected}</p>
      <DialogFooter>
        <Button variant="ghost" onClick={close}>
          {labels.cancel}
        </Button>
      </DialogFooter>
    </>
  );
}
