/** Count declared and draft Read identities per producer without counting hydration twice. */
import type { CanvasRelationalTreeInput } from './canvasRelationalTreeProjection';

type Input = Pick<CanvasRelationalTreeInput, 'sourceNodeId' | 'relationId'>;

export function canvasModelInputInstances(
  applied: readonly Input[],
  pending: readonly Input[]
): ReadonlyMap<string, readonly string[]> {
  const members = new Map<string, Set<string>>();
  for (const { sourceNodeId, relationId } of [...applied, ...pending]) {
    if (sourceNodeId == null || relationId == null) continue;
    const ids = members.get(sourceNodeId) ?? new Set<string>();
    ids.add(relationId);
    members.set(sourceNodeId, ids);
  }
  return new Map([...members].map(([key, ids]) => [key, [...ids]]));
}
