/** Present the candidate table and derive the requested physical column aliases. */
import { inspectPostgresInstanceSource } from '@dvt/postgres-projection';
import type { CanonicalNode } from '../../types/canonical';

type Binding = NonNullable<CanonicalNode['instanceSource']>;
export function sourceLabel(node: CanonicalNode) {
  const metadata = node.metadata;
  return metadata?.schema && metadata?.tableName
    ? [metadata.schema, metadata.tableName].join('.')
    : node.name;
}

export function sourceMapping(binding: Binding, field: string, column: string): Binding {
  const columns = new Map(Object.entries(binding.columns ?? {}));
  if (!column || field === column) columns.delete(field);
  else columns.set(field, column);
  return columns.size
    ? { ...binding, columns: Object.fromEntries(columns) }
    : { nodeId: binding.nodeId };
}

export function sourceOption(node: CanonicalNode): boolean {
  if (node.kind !== 'dvt:source' || !node.metadata?.connectedSourceRef) return false;
  return !node.definitionId && !node.sourceDefinitionId;
}

export function sourceReview(
  definition: CanonicalNode,
  sources: readonly CanonicalNode[],
  binding: Binding | undefined
) {
  if (!binding) return null;
  const source = sources.find((n) => n.id === binding.nodeId);
  return source ? inspectPostgresInstanceSource(definition, source, binding) : null;
}
