/** Use the current producer edges to distinguish consumed fields from new bindings. */
import type { ModelSqlInputAddition } from '@dvt/contracts';
import {
  resolveProducerGraph,
  SubstraitAnalysisError,
  type ProducerGraph,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';

export function missingSqlInputBindings(
  graph: ProducerGraph,
  consumed: readonly ModelSqlInputAddition[]
): ModelSqlInputAddition[] {
  const selected = new Map<string, Set<string>>();
  for (const edge of graph.edges) {
    if (edge.targetId !== graph.targetId || edge.inputBindings == null) continue;
    selected.set(
      edge.sourceId,
      new Set(edge.inputBindings.fields.map((field) => field.producerFieldId))
    );
  }
  return consumed.filter(({ nodeId, columnId }) => selected.get(nodeId)?.has(columnId) === false);
}

export function admitsSavedSqlBindings(graph: ProducerGraph, document: SubstraitDocument): boolean {
  const hasSelection = graph.edges.some(
    (edge) => edge.targetId === graph.targetId && edge.inputBindings != null
  );
  if (!hasSelection) return true;
  try {
    const documents = new Map(graph.documents).set(graph.targetId, document);
    resolveProducerGraph({ ...graph, documents });
    return true;
  } catch (error) {
    if (error instanceof SubstraitAnalysisError) return false;
    throw error;
  }
}
