/** Configure a connected output only when the isolated result still wraps the chosen producer. */
import {
  indexSubstraitRelations,
  type IndexedRelation,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import {
  readCanvasStagedCompositionSignature,
  type CanvasStagedOperation,
  type CanvasStagedOperationKind,
} from './canvasStagedOperation';
import { assignCanvasStagedRoot } from './canvasStagedOperationDocument';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { projectedWindow } from './canvasWindowBinding';
import type { GraphSnapshot } from './canvasRelationalTreeDraftGraph';
import type { CanvasConnection } from './canvasEdgeInsertion';
import type { selectedUnaryTools } from './canvasSelectedRelationTools';

export function changesOutputShape(kind: CanvasStagedOperationKind): boolean {
  return kind === 'aggregate' || kind === 'window';
}

export function canConfigureInsertion(
  kind: CanvasStagedOperationKind,
  edge: CanvasConnection
): kind is keyof typeof selectedUnaryTools | 'field_transform' {
  if (edge.consumer != null && changesOutputShape(kind)) return false;
  return configurableUnary(kind) || kind === 'field_transform';
}

function configurableUnary(
  kind: CanvasStagedOperationKind
): kind is keyof typeof selectedUnaryTools {
  return readCanvasStagedCompositionSignature(kind).editor === 'unary';
}

function isFieldProjection({ relType }: IndexedRelation['relation']): boolean {
  return relType.case === 'project' && relType.value.expressions.length === 0;
}

export function matchesInsertionKind(
  root: IndexedRelation,
  kind: CanvasStagedOperationKind,
  producer: string
): boolean {
  if (root.inputs.length !== 1 || root.inputs[0] !== producer) return false;
  if (kind === 'window') return projectedWindow(root.relation) != null;
  if (kind === 'field_transform') return isFieldProjection(root.relation);
  return (
    configurableUnary(kind) &&
    root.relation.relType.case === readCanvasStagedCompositionSignature(kind).operator
  );
}

export function configureConnectedOperation(
  graph: GraphSnapshot,
  edge: CanvasConnection,
  operation: CanvasStagedOperation,
  document?: SubstraitDocument | null
): GraphSnapshot | null {
  const kind = operation.operation;
  if (!document) return null;
  if (!canConfigureInsertion(kind, edge)) return null;
  const indexed = indexSubstraitRelations(document);
  if (!indexed.ok) return null;
  const root = indexed.index.relations.get(indexed.index.rootId);
  if (!root || !matchesInsertionKind(root, kind, edge.producer)) return null;
  const semanticDocument = encodeDvtSubstraitSemanticDocument(
    assignCanvasStagedRoot(document, operation.id)
  );
  const stagedOperations = graph.stagedOperations.map((op) =>
    op.id === operation.id ? { ...op, semanticDocument } : op
  );
  return { ...graph, stagedOperations };
}
