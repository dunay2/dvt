/** Canonical reference names and generated paths for the dbt plugin. */
import type { CanonicalNode } from '../../types/canonical';
import { isRecord } from '../../types/canonicalGuards';

/** Normalize dbt identifiers while preserving the caller's fallback verbatim. */
export function normalizeDbtIdentifier(value: string | undefined, fallback: string): string {
  const raw = value?.trim() ?? '';
  const normalized = raw
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();

  return normalized.length > 0 ? normalized : fallback;
}

export function dbtProperties(
  node: Pick<CanonicalNode, 'metadata'>
): Record<string, unknown> | undefined {
  const value = node.metadata?.dbt;
  return isRecord(value) ? value : undefined;
}

export function dbtModelReferenceName(
  node: Pick<CanonicalNode, 'id' | 'name' | 'metadata'>
): string {
  const name = dbtProperties(node)?.modelName;
  return normalizeDbtIdentifier(typeof name === 'string' ? name : node.name, node.id);
}

export function dbtModelSqlPath(modelName: string): string {
  return `models/${modelName}.sql`;
}
