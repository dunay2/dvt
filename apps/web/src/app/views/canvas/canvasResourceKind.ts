/** Present the same authoritative resource type in the catalogue and the inspector. */
import type { CanonicalNode } from '../../types/canonical';

export const canvasResourceLabels = {
  en: { source: 'Source', model: 'Model', seed: 'Seed', snapshot: 'Snapshot' },
  es: { source: 'Fuente', model: 'Modelo', seed: 'Semilla', snapshot: 'Instantánea' },
};
export type CanvasResourceKind = keyof typeof canvasResourceLabels.en;
export type CanvasResourceLabels = Readonly<Record<CanvasResourceKind, string>>;

const nodeKinds = new Map<string, CanvasResourceKind>([
  ['dvt:source', 'source'],
  ['dbt:source', 'source'],
  ['dvt:transform', 'model'],
  ['dbt:model', 'model'],
  ['dbt:seed', 'seed'],
  ['dbt:snapshot', 'snapshot'],
]);

function isResourceKind(value: string): value is CanvasResourceKind {
  return Object.hasOwn(canvasResourceLabels.en, value);
}

export function canvasResourceKind(node: CanonicalNode): CanvasResourceKind | undefined {
  const type = node.metadata?.resourceType;
  const explicit = typeof type === 'string' ? type.trim() : '';
  if (!explicit) return nodeKinds.get(node.kind);
  return isResourceKind(explicit) ? explicit : undefined;
}
