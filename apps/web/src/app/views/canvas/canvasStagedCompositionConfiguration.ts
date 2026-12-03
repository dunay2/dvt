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
import {
  mergePreparedCanvasCompositionOperands,
  readCanvasCompositionOperand,
} from './canvasCompositionOperands';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { suggestCanvasJoinPredicate } from './canvasSelectedJoin';
import { createSourceDocument } from './canvasSourceDocument';
import {
  resolveCanvasCompositionConnection,
  resolveCanvasCompositionInput,
  type CanvasCompositionConnection,
} from './canvasCompositionConnection';
import { derivedOutputDataType } from './canvasDerivedOutputExpression';
import {
  canvasStagedOperationAppliedOperation,
  deriveCanvasStagedCompositionState,
  readCanvasStagedCompositionSignature,
  type CanvasStagedOperation,
} from './canvasStagedOperation';
import { resolveCanvasStagedProducerDocument } from './canvasStagedOperationDocument';
import type { PendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { rebindCanvasUnionComposition } from './canvasRetainedUnionComposition';

export type CompositionGraph = [
  inputs: readonly CanvasDvtCompositionInput[],
  sources: readonly PendingSourceOccurrence[],
  operations: readonly CanvasStagedOperation[],
  canonical?: SubstraitDocument | null,
];

type MergedOperands = ReturnType<typeof mergePreparedCanvasCompositionOperands>;

function buildCompositionRoot(
  operation: CanvasStagedOperation,
  merged: MergedOperands,
  predicate: Parameters<typeof createCanonicalComposition>[0]['predicate']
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
    predicate,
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

type ConnectionIssue = Extract<CanvasCompositionConnection, { state: 'unavailable' }>['reason'];
export type CanvasStagedJoinField = Readonly<{
  id: string;
  name: string;
  dataType: string | null;
}>;

export type CanvasStagedJoinBlocker = Readonly<{
  reason: ConnectionIssue | 'incompatible-fields' | 'invalid-inputs';
  inputSummaries?: readonly string[];
  inputFields?: readonly (readonly CanvasStagedJoinField[])[];
}>;

function describeOperandTypes(
  { root, schema }: ReturnType<typeof readCanvasCompositionOperand>,
  inputs: readonly CanvasDvtCompositionInput[]
) {
  const physical = resolveCanvasCompositionInput(root.binding, inputs);
  const catalogTypes = new Map(physical?.fields.map((field) => [field.name, field.dataType]));
  const fields: CanvasStagedJoinField[] = root.fields
    .filter((field) => field.parentFieldId == null)
    .map((field) => ({
      id: field.fieldId,
      name: field.displayName ?? field.fieldId,
      dataType:
        catalogTypes.get(field.displayName ?? '') ??
        derivedOutputDataType(schema[field.outputOrdinal]!.type),
    }));
  const types = new Set(fields.map((field) => field.dataType));
  const summary = [root.binding.displayName, ...types].filter(Boolean).join(' · ');
  return { fields, summary };
}

export function prepareCompositionInputs(
  operation: CanvasStagedOperation,
  graph: CompositionGraph,
  needsJoinPredicate: boolean
) {
  try {
    const documents = resolveCompositionDocuments(operation, graph);
    if (documents == null) return { blocked: { reason: 'missing-input' } } as const;
    const connection = resolveCanvasCompositionConnection(documents, graph[0]);
    if (connection.state === 'unavailable')
      return { blocked: { reason: connection.reason } } as const;
    const operands = documents.map(readCanvasCompositionOperand);
    const predicate = needsJoinPredicate
      ? suggestCanvasJoinPredicate(
          operands.map(({ root, schema }) => ({ bindings: root.fields, fields: schema }))
        )
      : undefined;
    if (needsJoinPredicate && predicate == null) {
      const details = operands.map((operand) => describeOperandTypes(operand, graph[0]));
      const inputFields = details.map(({ fields }) => fields);
      return {
        blocked: {
          reason: 'incompatible-fields',
          inputSummaries: details.map(({ summary }) => summary),
          inputFields: inputFields.every((fields) => fields.length > 0) ? inputFields : undefined,
        },
      } as const;
    }
    return { operands, predicate, connection: connection.connection };
  } catch {
    return { blocked: { reason: 'invalid-inputs' } } as const;
  }
}

export function inspectCanvasPendingJoin(
  operation: CanvasStagedOperation | undefined,
  ...graph: CompositionGraph
): CanvasStagedJoinBlocker | undefined {
  if (operation == null) return undefined;
  if (
    readCanvasStagedCompositionSignature(operation.operation).operator !== 'join' ||
    deriveCanvasStagedCompositionState(operation) !== 'ready'
  )
    return undefined;
  return prepareCompositionInputs(operation, graph, true).blocked;
}

function configureReadyComposition(
  operation: CanvasStagedOperation,
  graph: CompositionGraph,
  needsJoinPredicate: boolean
): CanvasStagedOperation {
  try {
    const prepared = prepareCompositionInputs(operation, graph, needsJoinPredicate);
    if (prepared.blocked != null) return operation;
    const merged = mergePreparedCanvasCompositionOperands(prepared.operands);
    return materializeCanvasComposition(operation, merged, prepared.predicate);
  } catch {
    return operation;
  }
}

export function materializeCanvasComposition(
  operation: CanvasStagedOperation,
  merged: MergedOperands,
  predicate: Parameters<typeof createCanonicalComposition>[0]['predicate']
): CanvasStagedOperation {
  const root = buildCompositionRoot(operation, merged, predicate);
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
