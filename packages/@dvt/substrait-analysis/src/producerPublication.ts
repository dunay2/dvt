/** Authorize fields on the exact edges already bound by the producer graph. */
import { SubstraitAnalysisError } from './document.js';
import type { ProducerGraph, ProducerInputAuthority, ResolvedProducer } from './producerGraph.js';
import { deriveSubstraitPublication } from './relationPublication.js';

type PublicationScope = Pick<ResolvedProducer, 'document' | 'index'> &
  Readonly<{
    inputs: readonly ProducerInputAuthority[];
  }>;

type Edge = ProducerGraph['edges'][number];
type ReadFields = ProducerInputAuthority['entry']['fields'];

function publicationEdge(graph: ProducerGraph, nodeId: string, sourceId: string): Edge {
  const edge = graph.edges.find(
    (candidate) => candidate.targetId === nodeId && candidate.sourceId === sourceId
  );
  if (edge == null)
    throw new SubstraitAnalysisError('invalid_binding', 'Read publication is disconnected.');
  return edge;
}

function unpublished(name: string | undefined, limits: readonly ReadonlySet<string>[]): boolean {
  return name == null || limits.some((limit) => !limit.has(name));
}

function unavailableFields(
  graph: ProducerGraph,
  nodeId: string,
  { entry, sourceId }: ProducerInputAuthority
): string[] {
  const { inputBindings } = publicationEdge(graph, nodeId, sourceId);
  const producer = entry.binding.producerRef;
  const published = producer == null ? graph.sourcePublications?.get(sourceId) : undefined;
  const limits: ReadonlySet<string>[] = [];
  if (published) limits.push(published);
  if (inputBindings)
    limits.push(new Set(inputBindings.fields.map((field) => field.producerFieldId)));
  if (!limits.length) return [];
  const names =
    producer &&
    new Map(producer.fields.map((binding) => [binding.fieldId, binding.producerFieldId]));
  const nameOf = (field: ReadFields[number]): string | undefined =>
    names ? names.get(field.fieldId) : field.displayName;
  return entry.fields
    .filter((field) => unpublished(nameOf(field), limits))
    .map((field) => field.fieldId);
}

function checkPublication(resolved: PublicationScope, denied: ReadonlySet<string>): void {
  const validity = deriveSubstraitPublication(resolved.document, denied);
  for (const [id, publication] of validity) {
    if (
      resolved.index.relations.get(id)!.relation.relType.case === 'read' &&
      id !== resolved.index.rootId
    )
      continue;
    if (publication.rowUnavailable || publication.unavailableFieldIds.length > 0)
      throw new SubstraitAnalysisError(
        'invalid_binding',
        'Operation references an unpublished input field.',
        id
      );
  }
}

export function requireProducerPublication(
  graph: ProducerGraph,
  nodeId: string,
  resolved: PublicationScope
): void {
  const denied = new Set(
    resolved.inputs.flatMap((input) => unavailableFields(graph, nodeId, input))
  );
  if (denied.size) checkPublication(resolved, denied);
}
