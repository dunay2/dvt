/** Bind a single insertion to the input and model revision that opened its dialog. */
import { useState } from 'react';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { acceptsCanvasInsertion, type CanvasConnection } from './canvasEdgeInsertion';
import type { CanvasStagedOperationKind } from './canvasStagedOperation';
import type { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';

type Model = ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
type Props = Readonly<{ model: Model; enabled: boolean; openInspector: () => void }>;
export type InsertionIntent = Readonly<{
  edge: CanvasConnection;
  held?: string;
  kind: CanvasStagedOperationKind;
  snapshot: Model['session']['insertion']['snapshot'];
  revision: number | undefined;
  inputRevision: Model['inputRevision'];
}>;

export function useInsertionRequest({ model }: Props) {
  const [intent, setIntent] = useState<InsertionIntent | null>(null);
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
      inputRevision: model.inputRevision,
      revision: session.analysis?.revision,
    });
    return true;
  }
  return { request, intent, undo, close: () => setIntent(null) };
}

function isStale(intent: InsertionIntent, { model, enabled }: Props) {
  return (
    !enabled ||
    intent.inputRevision !== model.inputRevision ||
    intent.snapshot !== model.session.insertion.snapshot ||
    intent.revision !== model.session.analysis?.revision
  );
}
type DialogProps = Props & Readonly<{ intent: InsertionIntent; close: () => void }>;

export function useInsertionDialog(props: DialogProps) {
  const { intent, model, openInspector } = props;
  const [kind, setKind] = useState(intent.kind);
  const [failed, setFailed] = useState(false);
  const stale = isStale(intent, props);
  const output = intent.edge.consumer == null;
  function accept(document: SubstraitDocument) {
    if (
      stale ||
      !model.session.insertion.insert(
        { edge: intent.edge, kind, held: intent.held, document },
        model.selectRelation
      )
    ) {
      setFailed(true);
      return false;
    }
    openInspector();
    return true;
  }
  return { kind, setKind, failed, stale, output, accept };
}
