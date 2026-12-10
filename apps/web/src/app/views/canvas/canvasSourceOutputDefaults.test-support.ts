import {
  indexSubstraitRelations,
  type IndexedRelation,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import { createSourceCross } from './canvasSourceCross';
import { createSourceJoin } from './canvasSourceJoin';
import { source } from './canvasRelationalOperator.test-support';
import type { PendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';

export function documentIndex(document: SubstraitDocument) {
  const result = indexSubstraitRelations(document);
  if (!result.ok) throw result.error;
  return result.index;
}

export function fixture(operation: 'join' | 'cross' = 'join'): {
  document: SubstraitDocument;
  reads: readonly IndexedRelation[];
} {
  const document =
    operation === 'cross'
      ? createSourceCross(
          ['client', 'orders'].map((name, side) => ({
            ...source(name),
            fields: (side === 0 ? ['id', 'country'] : ['id', 'amount']).map((name) => ({
              name,
              dataType: 'text',
              joinDataType: 'string' as const,
            })),
          }))
        )
      : createSourceJoin({
          left: { source: source('client'), fields: ['id', 'country'] },
          right: { source: source('orders'), fields: ['id', 'amount'] },
          leftFieldName: 'id',
          rightFieldName: 'id',
          targetNodeId: 'model',
        });
  const index = documentIndex(document);
  const reads = [...index.relations.values()]
    .filter((entry) => entry.relation.relType.case === 'read')
    .sort((left, right) => left.binding.relAnchor - right.binding.relAnchor);
  return { document, reads };
}

export function pending(
  read: IndexedRelation,
  initialOutputFieldIds: readonly string[]
): PendingSourceOccurrence {
  if (read.binding.displayName == null) throw new Error('Expected a named Source occurrence.');
  return {
    sourceNodeId: read.binding.producerRef?.nodeId ?? read.binding.displayName,
    read: { ...read, binding: { ...read.binding, displayName: read.binding.displayName } },
    initialOutputFieldIds,
  };
}
