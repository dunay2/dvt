/** Resolve all direct consumers before deciding if a Source has an exclusive dbt owner. */
import type { CanonicalNode, CanonicalEdge } from '../../types/canonical';

export function indexFlowSourceMembership(
  nodes: ReadonlyMap<string, CanonicalNode>,
  edges: readonly CanonicalEdge[],
  files: ReadonlyMap<string, CanonicalNode>
) {
  const consumers = new Map<string, Set<string>>();
  const external = new Set<string>();
  for (const { sourceId, targetId, relation } of edges) {
    external.add(targetId);
    if (nodes.get(sourceId)?.kind !== 'dvt:source') continue;
    if (relation !== 'lineage' || nodes.get(targetId)?.kind !== 'dvt:transform') {
      external.add(sourceId);
      continue;
    }
    const models = consumers.get(sourceId) ?? new Set<string>();
    models.add(targetId);
    consumers.set(sourceId, models);
  }
  for (const id of external) consumers.delete(id);
  return { flowSourceConsumers: consumers, compactSourceOwner: fileSourceOwners(consumers, files) };
}

function fileSourceOwners(
  consumers: ReadonlyMap<string, ReadonlySet<string>>,
  files: ReadonlyMap<string, CanonicalNode>
): ReadonlyMap<string, string> {
  const owners = new Map<string, string>();
  for (const [id, targets] of consumers) {
    if (targets.size !== 1) continue;
    const [target] = targets;
    if (target && files.has(target)) owners.set(id, target);
  }
  return owners;
}
