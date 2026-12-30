/** Read and project one fully configured chain in a single authoring transaction. */
import { indexSubstraitRelations, type SubstraitDocument } from '@dvt/substrait-analysis';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import {
  decodeCanvasStagedOperation,
  projectCanvasStagedDocument,
} from './canvasStagedOperationDocument';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';

import { canvasCanonicalProducerIdentity } from './canvasCanonicalProducerIdentity';

export function resolveCanonicalEditingDocument(
  base: SubstraitDocument | null,
  operations: readonly CanvasStagedOperation[]
) {
  if (!base || !operations.length) return base;
  const indexed = indexSubstraitRelations(base);
  if (!indexed.ok) return null;
  const root = indexed.index.rootId;
  const full = resolveConfiguredConsumers(root, base, operations);
  if (!full || full === base) return full;
  const embedded = projectCanvasStagedDocument(full, root);
  return sameProducer(embedded, base) ? full : null;
}

function sameProducer(embedded: SubstraitDocument | null, base: SubstraitDocument) {
  const identity = embedded && canvasCanonicalProducerIdentity(embedded);
  return identity != null && identity === canvasCanonicalProducerIdentity(base);
}

/** Edit an ancestor in its complete configured tree so the canonical command rebinds consumers. */
export function resolveCanvasStagedEditingDocument(
  operation: CanvasStagedOperation,
  operations: readonly CanvasStagedOperation[]
): SubstraitDocument | null {
  return resolveConfiguredConsumers(
    operation.id,
    decodeCanvasStagedOperation(operation),
    operations
  );
}

function resolveConfiguredConsumers(
  producer: string,
  initial: SubstraitDocument | null,
  operations: readonly CanvasStagedOperation[]
): SubstraitDocument | null {
  let document = initial;
  let id = producer;
  const visited = new Set<string>();
  while (!visited.has(id)) {
    visited.add(id);
    const consumer = operations.find((candidate) => candidate.inputs.includes(id));
    if (consumer?.semanticDocument == null) return document;
    const next = decodeCanvasStagedOperation(consumer);
    if (!next || !includesProducer(next, consumer.id, producer)) return null;
    document = next;
    id = consumer.id;
  }
  return null;
}

function includesProducer(document: SubstraitDocument, root: string, producer: string) {
  const indexed = indexSubstraitRelations(document);
  return indexed.ok && indexed.index.rootId === root && indexed.index.relations.has(producer);
}

export function projectCanonicalRoot(
  base: SubstraitDocument,
  before: SubstraitDocument,
  document: SubstraitDocument
) {
  if (base === before) return document;
  const indexed = indexSubstraitRelations(base);
  if (!indexed.ok) return null;
  return projectCanvasStagedDocument(document, indexed.index.rootId);
}

export function projectConfiguredOperation(
  document: SubstraitDocument,
  operation: CanvasStagedOperation
): CanvasStagedOperation {
  const projected = projectCanvasStagedDocument(document, operation.id);
  if (!projected) return operation;
  const { configurationDocument: _retained, ...configured } = operation;
  return { ...configured, semanticDocument: encodeDvtSubstraitSemanticDocument(projected) };
}
