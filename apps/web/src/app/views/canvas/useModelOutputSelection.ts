/** Model output is a view of one terminal relation, including the disconnected draft case. */
import { useState } from 'react';
import type { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';

type Model = ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
export type CanvasModelOutputInspectorState = ReturnType<typeof useModelOutputSelection>;

function terminalRelation(model: Model) {
  if (model.session.active) return model.session.output.relationId ?? null;
  return model.projection?.root.relationId ?? null;
}

function terminalTarget(model: Model) {
  const root = model.projection?.root;
  const id = terminalRelation(model);
  const applied = root != null && id != null && root.relationId === id;
  return {
    node: applied ? root : null,
    pendingId: applied ? null : id,
    ordinal: 1,
  };
}

function operationTarget(model: Model) {
  const pendingId = model.session.staged.selectedId ?? model.session.occurrences.selectedId;
  const node = model.selectedNode;
  const applied = pendingId == null && node?.relationId === model.selectedRelationId;
  return { node: applied ? node : null, pendingId, ordinal: model.selectedOrdinal };
}

export function useModelOutputSelection(model: Model, conditionPending: boolean) {
  const [open, setOpen] = useState(model.projection != null && !model.session.active);
  const [pending, setPending] = useState(false);
  function inspect() {
    // A pending form owns its working selection until Apply or Cancel.
    if (!conditionPending && !pending) model.selectRelation(terminalRelation(model));
    setOpen(true);
  }
  return {
    open,
    setOpen,
    inspect,
    pending,
    setPending,
    target: open ? terminalTarget(model) : operationTarget(model),
  };
}
