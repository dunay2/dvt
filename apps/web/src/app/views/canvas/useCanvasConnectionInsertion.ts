/** Bind insertion and single-step undo to the exact editable model revision. */
import { useState } from 'react';
import { projectCanvasCanonicalGraphEditing } from './canvasCanonicalGraphEditing';
import type { useCanvasRelationalGraphAuthoring } from './useCanvasRelationalGraphAuthoring';
import { insertOnCanvasEdge, type CanvasConnection } from './canvasEdgeInsertion';
import {
  createCanvasStagedOperation,
  type CanvasStagedOperationKind,
} from './canvasStagedOperation';
import type { GraphSnapshot } from './canvasRelationalTreeDraftGraph';

type Scope = Parameters<typeof useCanvasRelationalGraphAuthoring>[0];
type Previous = Readonly<{ after: GraphSnapshot; restore: () => void }>;

function upToDate(analysis: NonNullable<Scope['analysis']>) {
  return (
    !analysis.error &&
    analysis.revision === analysis.session.revision &&
    !!analysis.document &&
    analysis.session.hasDocument(analysis.document)
  );
}
function currentGraph(
  { state, analysis, sourceNodeIds, outputRelationId }: Scope,
  edge: CanvasConnection
): GraphSnapshot | null {
  const snapshot = state.graphSnapshot;
  const current = { ...snapshot, outputRelationId };
  if (analysis?.document == null) return current;
  if (!upToDate(analysis)) return null;
  const doc = analysis.document;
  if (edge.consumer == null || snapshot.stagedOperations.some((op) => op.id === edge.consumer)) {
    return { ...current, joinDraft: doc };
  }
  const graph = projectCanvasCanonicalGraphEditing(doc, sourceNodeIds);
  if (!graph) return null;
  return {
    ...current,
    joinDraft: null,
    inputRecovery: null,
    stagedOperations: [...graph.operations, ...snapshot.stagedOperations],
    pendingSources: [...graph.sources, ...snapshot.pendingSources],
  };
}

function prepareInsertion(
  scope: Scope,
  edge: CanvasConnection,
  kind: CanvasStagedOperationKind,
  held?: string
) {
  const graph = currentGraph(scope, edge);
  if (graph == null) return null;
  const operation =
    held == null
      ? createCanvasStagedOperation(kind)
      : graph.stagedOperations.find((op) => op.id === held);
  if (operation?.operation !== kind) return null;
  const after = insertOnCanvasEdge(graph, edge, operation);
  return after == null ? null : { after, id: operation.id };
}

function undoAction(scope: Scope, previous: Previous | null) {
  if (!scope.editable || previous?.after !== scope.state.graphSnapshot) return;
  return previous.restore;
}

export function useCanvasConnectionInsertion(scope: Scope) {
  const [previous, setPrevious] = useState<Previous | null>(null);
  const { editable, state, start } = scope;
  const snapshot = state.graphSnapshot;
  const restore = () => {
    if (!state.active) state.reset();
    else state.replaceTopology(snapshot, state.selectedStagedOperationId, state.operation);
    setPrevious(null);
  };
  function insert(edge: CanvasConnection, kind: CanvasStagedOperationKind, held?: string) {
    if (!editable) return false;
    const change = prepareInsertion(scope, edge, kind, held);
    if (change == null || !start()) return false;
    setPrevious({ after: change.after, restore });
    state.replaceTopology(
      change.after,
      change.id,
      change.after.joinDraft == null ? null : state.operation
    );
    return true;
  }
  return { insert, snapshot, undo: undoAction(scope, previous) };
}
