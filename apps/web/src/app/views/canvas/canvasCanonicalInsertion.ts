/** Keep a canonical insertion on the revisioned selected-relation transaction. */
import { indexSubstraitRelations, type SubstraitDocument } from '@dvt/substrait-analysis';
import { availableOperation, type CanvasConnection } from './canvasEdgeInsertion';
import { changesOutputShape, matchesInsertionKind } from './canvasOutputConfiguration';
import type { GraphSnapshot } from './canvasRelationalTreeDraftGraph';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import {
  projectCanonicalRoot,
  projectConfiguredOperation,
  resolveCanonicalEditingDocument,
} from './canvasConfiguredConsumers';

export function canonicalConsumer(graph: GraphSnapshot, edge: CanvasConnection): string | null {
  const id = edge.consumer;
  return id && !graph.stagedOperations.some((op) => op.id === id) ? id : null;
}

function replacedPort(
  inputs: readonly string[] | undefined,
  ports: readonly string[] | undefined,
  { producer, port }: CanvasConnection
) {
  if (!inputs || !ports) return null;
  if (inputs[port] !== producer || ports.length !== inputs.length) return null;
  if (ports.some((id, index) => index !== port && id !== inputs[index])) return null;
  return ports[port];
}

function indexRevision(before: SubstraitDocument, after: SubstraitDocument) {
  const previous = indexSubstraitRelations(before);
  const next = indexSubstraitRelations(after);
  if (!previous.ok || !next.ok) return null;
  if (next.index.rootId !== previous.index.rootId) return null;
  return { previous, next };
}

function insertedInput(
  before: SubstraitDocument,
  after: SubstraitDocument,
  edge: CanvasConnection
) {
  const indexed = indexRevision(before, after);
  if (!indexed || !edge.consumer) return null;
  const { previous, next } = indexed;
  const inputs = previous.index.relations.get(edge.consumer)?.inputs;
  const ports = next.index.relations.get(edge.consumer)?.inputs;
  const id = replacedPort(inputs, ports, edge);
  if (!id || previous.index.relations.has(id)) return null;
  return next.index.relations.get(id);
}

export function acceptCanonicalInsertion(
  graph: GraphSnapshot,
  edge: CanvasConnection,
  operation: CanvasStagedOperation,
  document: SubstraitDocument
) {
  const { id, operation: kind } = operation;
  if (!graph.joinDraft || changesOutputShape(kind)) return null;
  if (!availableOperation(graph, operation)) return null;
  const before = resolveCanonicalEditingDocument(graph.joinDraft, graph.stagedOperations);
  if (!before) return null;
  const input = insertedInput(before, document, edge);
  if (!input || !matchesInsertionKind(input, kind, edge.producer)) return null;
  const joinDraft = projectCanonicalRoot(graph.joinDraft, before, document);
  if (!joinDraft) return null;
  const stagedOperations = graph.stagedOperations
    .filter((op) => op.id !== id)
    .map((op) => projectConfiguredOperation(document, op));
  return {
    after: { ...graph, joinDraft, stagedOperations },
    id: null,
    relationId: input.binding.relationId,
  };
}
