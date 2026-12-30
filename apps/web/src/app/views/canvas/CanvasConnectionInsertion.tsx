/** Present a confirmed insertion for an exact edge of this model. */
import { useState, type ReactNode } from 'react';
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
import { acceptsCanvasInsertion, type CanvasConnection } from './canvasEdgeInsertion';
import { CanvasConnectionIntent } from './canvasConnectionIntent';
import type { CanvasStagedOperationKind } from './canvasStagedOperation';
import { CanvasExcludedOperations } from './CanvasExcludedOperations';

type Model = ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
type Props = Readonly<{
  model: Model;
  copy: CanvasRelationalTreeWorkbenchCopy;
  enabled: boolean;
  openInspector: () => void;
  host?: HTMLElement | null;
}>;
type Intent = Readonly<{
  edge: CanvasConnection;
  held?: string;
  kind: CanvasStagedOperationKind;
  snapshot: Model['session']['insertion']['snapshot'];
  revision: number | undefined;
}>;
const options = ['filter', 'sort', 'fetch'] as const;
function connectionName(id: string | null, { model, copy }: Props) {
  if (id == null) return copy.relationalTreeOutputLabel;
  const root = model.projection?.root;
  const node = root && flattenCanvasRelationalTree(root).find((item) => item.relationId === id);
  if (node) return resolveCanvasRelationalNodeCopy(node, copy).title;
  const op = model.session.staged.operations.find((item) => item.id === id);
  return op ? copy[resolveCanvasRelationalOperationPresentation(op.operation).labelKey] : id;
}

function useInsertionRequest({ model }: Props) {
  const [intent, setIntent] = useState<Intent | null>(null);
  const { session } = model;
  const { snapshot, undo } = session.insertion;
  function request(edge: CanvasConnection, held?: string) {
    const op = session.staged.operations.find((item) => item.id === held);
    if (held != null && !acceptsCanvasInsertion(op)) return false;
    setIntent({
      edge,
      held,
      kind: op?.operation ?? 'filter',
      snapshot,
      revision: session.analysis?.revision,
    });
    return true;
  }
  return { request, intent, undo, close: () => setIntent(null) };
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

function isStale(intent: Intent, { model, enabled }: Props) {
  return (
    !enabled ||
    intent.snapshot !== model.session.insertion.snapshot ||
    intent.revision !== model.session.analysis?.revision
  );
}
function InsertionDialog({
  intent,
  close,
  ...props
}: Props & Readonly<{ intent: Intent; close: () => void }>) {
  const { model, copy } = props;
  const [kind, setKind] = useState(intent.kind);
  const [failed, setFailed] = useState(false);
  const language = useApplicationLanguageStore((s) => s.language);
  const labels = resolveCanvasSemanticEditorCopy(language).connections;
  const { insertion } = model.session;
  const stale = isStale(intent, props);
  const confirm = () => {
    if (stale || !insertion.insert(intent.edge, kind, intent.held)) return setFailed(true);
    props.openInspector();
    close();
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent data-slot="canvas-insert-confirm">
        <DialogTitle>{labels.insert}</DialogTitle>
        <DialogDescription>
          {connectionName(intent.edge.producer, props)} →{' '}
          {copy[resolveCanvasRelationalOperationPresentation(kind).labelKey]} →{' '}
          {connectionName(intent.edge.consumer, props)}
          {intent.edge.consumer != null ? ' · ' + (intent.edge.port + 1) : ''}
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
        {(failed || stale) && <p role="alert">{labels.rejected}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            {labels.cancel}
          </Button>
          <Button disabled={stale} onClick={confirm} data-slot="canvas-insert-accept">
            {labels.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
