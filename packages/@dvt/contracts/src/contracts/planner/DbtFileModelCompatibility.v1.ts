/**
 * Owned concern: assess the selected dbt lineage against the PostgreSQL execution profile.
 * @baseline ADR-0060: native IDs and dependency edges belong to the project manifest.
 * @decision Compute upstream Python causes before command selection hides ephemeral or test parents.
 * @consequence An independent SQL branch remains executable even when it shares an ancestor.
 * @version 1.0.0
 */
import type { DbtProjectGraphProjection } from './DbtProjectGraphProjection.v1.js';

type Resource = Pick<
  DbtProjectGraphProjection['nodes'][number],
  'uniqueId' | 'resourceType' | 'originalFilePath'
>;
type Link = Pick<
  DbtProjectGraphProjection['edges'][number],
  'sourceUniqueId' | 'targetUniqueId' | 'relation'
>;

export function isDbtPythonFile(path: string | undefined): boolean {
  return path?.toLowerCase().endsWith('.py') === true;
}

function consumersByParent(edges: readonly Link[]): Map<string, string[]> {
  const consumers = new Map<string, string[]>();
  for (const { sourceUniqueId, targetUniqueId, relation } of edges) {
    if (relation !== 'dependency' && relation !== 'test_target') continue;
    const children = consumers.get(sourceUniqueId) ?? [];
    children.push(targetUniqueId);
    consumers.set(sourceUniqueId, children);
  }
  return consumers;
}

function pythonModels(nodes: readonly Resource[]): Map<string, string> {
  const causes = new Map<string, string>();
  for (const node of nodes) {
    if (node.resourceType === 'model' && isDbtPythonFile(node.originalFilePath)) {
      causes.set(node.uniqueId, node.uniqueId);
    }
  }
  return causes;
}

export function postgresDbtPythonBlockers(
  project: Readonly<{
    adapterType?: string | undefined;
    nodes: readonly Resource[];
    edges: readonly Link[];
  }>
): ReadonlyMap<string, string> {
  if (project.adapterType !== 'postgres') return new Map<string, string>();
  const causes = pythonModels(project.nodes);
  if (!causes.size) return causes;
  const consumers = consumersByParent(project.edges);
  // Map iteration visits new entries in insertion order. Each resource enters the queue once.
  for (const [id, cause] of causes) {
    for (const child of consumers.get(id) ?? []) {
      if (!causes.has(child)) causes.set(child, cause);
    }
  }
  return causes;
}

export function findDbtPythonBlocker(
  causes: ReadonlyMap<string, string> | undefined,
  selection: readonly string[]
): string | undefined {
  if (!causes?.size) return;
  for (const id of selection) {
    const cause = causes.get(id);
    if (cause !== undefined) return cause;
  }
  return undefined;
}
