/** Bind insertion and single-step undo to the exact editable model revision. */
import { useState } from 'react';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { configureConnectedOperation } from './canvasOutputConfiguration';
import { acceptCanonicalInsertion, canonicalConsumer } from './canvasCanonicalInsertion';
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
function currentGraph({ state, analysis, outputRelationId }: Scope): GraphSnapshot | null {
  const snapshot = state.graphSnapshot;
  const current = { ...snapshot, outputRelationId };
  if (analysis?.document == null) return current;
  if (!upToDate(analysis)) return null;
  return { ...current, joinDraft: analysis.document };
}

type Insertion = Readonly<{
  edge: CanvasConnection;
  kind: CanvasStagedOperationKind;
  held?: string;
  document: SubstraitDocument;
}>;
function prepareInsertion(scope: Scope, { edge, kind, held, document }: Insertion) {
  const graph = currentGraph(scope);
  if (graph == null) return null;
  const operation =
    held == null
      ? createCanvasStagedOperation(kind)
      : graph.stagedOperations.find((op) => op.id === held);
  if (operation?.operation !== kind) return null;
  if (canonicalConsumer(graph, edge))
    return acceptCanonicalInsertion(graph, edge, operation, document);
  const replaced = insertOnCanvasEdge(graph, edge, operation);
  if (!replaced) return null;
  const after = configureConnectedOperation(replaced, edge, operation, document);
  return after == null ? null : { after, id: operation.id, relationId: null };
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
  function insert(request: Insertion, select: (id: string) => void) {
    if (!editable) return false;
    const change = prepareInsertion(scope, request);
    if (change == null || !start()) return false;
    setPrevious({ after: change.after, restore });
    state.replaceTopology(
      change.after,
      change.id,
      change.after.joinDraft == null ? null : state.operation
    );
    if (change.relationId) select(change.relationId);
    return true;
  }
  return { insert, snapshot, undo: undoAction(scope, previous) };
}
