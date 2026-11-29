/**
 * Owned concern: configure staged compositions from exact producer operands.
 * @baseline GH-3271-COMPOSITION-CONCERNS: configuration consumes canonical subtrees.
 * @decision Reuse composition, connection and schema owners for fixed and repeated inputs.
 * @consequence Rejected configuration preserves the pending operation without partial semantics.
 * @version 1.0.0
 */
import { type SubstraitDocument } from '@dvt/substrait-analysis';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { createCanonicalComposition } from './canvasCanonicalComposition';
import { mergeCanvasCompositionOperands } from './canvasCompositionOperands';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { suggestCanvasJoinPredicate } from './canvasSelectedJoin';
import { createSourceDocument } from './canvasSourceDocument';
import { resolveCanvasCompositionConnection } from './canvasCompositionConnection';
import {
  canvasStagedOperationAppliedOperation,
  deriveCanvasStagedCompositionState,
  readCanvasStagedCompositionSignature,
  type CanvasStagedOperation,
} from './canvasStagedOperation';
import { resolveCanvasStagedProducerDocument } from './canvasStagedOperationDocument';
import type { PendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { rebindCanvasUnionComposition } from './canvasRetainedUnionComposition';

type CompositionGraph = [
  inputs: readonly CanvasDvtCompositionInput[],
  sources: readonly PendingSourceOccurrence[],
  operations: readonly CanvasStagedOperation[],
  canonical?: SubstraitDocument | null,
];

type MergedOperands = ReturnType<typeof mergeCanvasCompositionOperands>;

function buildCompositionRoot(
  operation: CanvasStagedOperation,
  merged: MergedOperands,
  needsJoinPredicate: boolean
) {
  if (operation.configurationDocument != null)
    return rebindCanvasUnionComposition(operation, merged);
  const canonicalOperation = canvasStagedOperationAppliedOperation(operation.operation, null);
  const { plan, operands, nextAnchor } = merged;
  return createCanonicalComposition({
    plan,
    binding: {
      relationId: operation.id,
      relAnchor: nextAnchor,
      displayName: canonicalOperation,
    },
    operation: canonicalOperation,
    inputs: operands.map(({ root }) => root),
    schemas: operands.map(({ schema }) => schema),
    predicate: needsJoinPredicate
      ? suggestCanvasJoinPredicate(
          operands.map(({ root, schema }) => ({ bindings: root.fields, fields: schema }))
        )
      : undefined,
  });
}

function resolveCompositionDocuments(
  operation: CanvasStagedOperation,
  [, sources, operations, canonical = null]: CompositionGraph
): SubstraitDocument[] | null {
  const documents: SubstraitDocument[] = [];
  for (const relationId of operation.inputs) {
    const document = resolveCanvasStagedProducerDocument({
      relationId,
      canonical,
      operations,
      sources,
    });
    if (document == null) return null;
    documents.push(document);
  }
  return documents;
}

function configureReadyComposition(
  operation: CanvasStagedOperation,
  graph: CompositionGraph,
  needsJoinPredicate: boolean
): CanvasStagedOperation {
  try {
    const documents = resolveCompositionDocuments(operation, graph);
    if (documents == null) return operation;
    const [inputs] = graph;
    if (resolveCanvasCompositionConnection(documents, inputs).state !== 'available')
      return operation;
    const merged = mergeCanvasCompositionOperands(documents);
    const root = buildCompositionRoot(operation, merged, needsJoinPredicate);
    const { configurationDocument: _retained, ...configured } = operation;
    return {
      ...configured,
      semanticDocument: encodeDvtSubstraitSemanticDocument(
        createSourceDocument(
          [...merged.operands.flatMap(({ entries }) => entries), root],
          root,
          'extensions' in root ? (root.extensions ?? merged.plan) : merged.plan
        )
      ),
    };
  } catch {
    return operation;
  }
}

export function configureCanvasStagedComposition(
  operation: CanvasStagedOperation,
  ...graph: CompositionGraph
): CanvasStagedOperation {
  const signature = readCanvasStagedCompositionSignature(operation.operation);
  if (signature.configuration !== 'composition') return operation;
  switch (deriveCanvasStagedCompositionState(operation)) {
    case 'configured':
      return operation;
    case 'ready':
      return configureReadyComposition(operation, graph, signature.operator === 'join');
    case 'unbound':
    case 'partially-bound': {
      if (operation.semanticDocument == null) return operation;
      const { semanticDocument: _discarded, ...pending } = operation;
      return pending;
    }
  }
}
