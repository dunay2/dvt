/** Derive eligible upstream resources from one authorized graph. No second identity registry. */
import { isRecord } from '../../types/canonicalGuards';
import { normalizeDbtIdentifier } from '../../plugins/dbt/dbtIdentifier';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import { isObjectFilePostgresNode } from './objectFilePostgresAuthoringModel';

type Resource = Pick<CanonicalNode, 'kind' | 'metadata'>;
type Graph = Readonly<{
  nodes: readonly CanonicalNode[];
  edges: readonly (Pick<CanonicalEdge, 'sourceId' | 'targetId'> &
    Partial<Pick<CanonicalEdge, 'relation'>>)[];
}>;

export function dbtProperties(node: Resource): Record<string, unknown> | undefined {
  const value = node.metadata?.dbt;
  return isRecord(value) ? value : undefined;
}

export function hasDbtCompatibilityMetadata(node: Resource): boolean {
  return dbtProperties(node) != null || node.metadata?.authority === 'dbt-project-files';
}

export function isDbtCompatibleSource(node: Resource): boolean {
  return node.kind === 'dvt:source' && hasDbtCompatibilityMetadata(node);
}

export function isDbtCompatibleModel(node: Resource): boolean {
  return node.kind === 'dvt:transform' && hasDbtCompatibilityMetadata(node);
}

export function isValidDbtModelName(name: unknown): boolean {
  return (
    name === undefined ||
    (typeof name === 'string' && name.length > 0 && normalizeDbtIdentifier(name, '') === name)
  );
}

export function dbtModelReferenceName(node: CanonicalNode): string {
  const name = dbtProperties(node)?.modelName;
  return normalizeDbtIdentifier(typeof name === 'string' ? name : node.name, node.id);
}

/** A single dbt package cannot contain two resources at the same model path. */
export function validateDbtRelationNames(nodes: readonly CanonicalNode[]): string | null {
  const names = new Set<string>();
  for (const node of nodes) {
    if (!isDbtCompatibleModel(node)) continue;
    if (!isValidDbtModelName(dbtProperties(node)?.modelName)) return 'Invalid dbt model name.';
    const name = dbtModelReferenceName(node);
    if (names.has(name)) return 'Duplicate logical dbt model name.';
    names.add(name);
  }
  return null;
}

function isWarehouseSource(node: CanonicalNode): boolean {
  return node.pluginId === 'dvt.warehouse-source' && node.kind === 'dvt:source';
}

function eligible(node: CanonicalNode): boolean {
  return (
    isDbtCompatibleSource(node) ||
    isDbtCompatibleModel(node) ||
    isWarehouseSource(node) ||
    isObjectFilePostgresNode(node)
  );
}

export function resolveDbtModelConnectedOrigin(
  compatibleOrigins: readonly CanonicalNode[],
  selectedSourceId: string
): CanonicalNode | undefined {
  if (compatibleOrigins.length === 1) return compatibleOrigins[0];
  const id = selectedSourceId.trim();
  return compatibleOrigins.find((candidate) => candidate.id === id);
}

export function indexConnectedDbtResources({ nodes, edges }: Graph, target: 'model' | 'test') {
  const allowed = target === 'test' ? isDbtCompatibleModel : eligible;
  const resources = new Map(nodes.filter(allowed).map((node) => [node.id, node]));
  const inputs = new Map<string, Set<CanonicalNode>>();
  for (const { sourceId, targetId, relation } of edges) {
    if (
      relation !== undefined &&
      relation !== 'lineage' &&
      !(target === 'test' && relation === 'validation')
    )
      continue;
    const source = resources.get(sourceId);
    if (!source) continue;
    const connected = inputs.get(targetId) ?? new Set<CanonicalNode>();
    connected.add(source);
    inputs.set(targetId, connected);
  }
  return (targetId: string) => Array.from(inputs.get(targetId) ?? []);
}

export function indexDbtOrigins(graph: Graph) {
  const inputs = indexConnectedDbtResources(graph, 'model');
  return (node: CanonicalNode, selectedId: string) => {
    const origins = inputs(node.id);
    return { origins, selected: resolveDbtModelConnectedOrigin(origins, selectedId) };
  };
}

/** Omit a target only if exactly one candidate is connected. */
export function selectConnectedDbtResource(
  candidates: readonly CanonicalNode[],
  requested: string
) {
  const id = requested.trim();
  if (id) return candidates.find((node) => node.id === id);
  return candidates.length === 1 ? candidates[0] : undefined;
}

// Reading a legacy graph may infer its sole connected resource. An explicit edit
// must never redirect a detached ID to that resource.
export function admitDbtOrigin(graph: Graph, node: CanonicalNode, requested: string) {
  const { origins } = readDbtRelations(graph, node, requested);
  return selectConnectedDbtResource(origins, requested);
}

export function readDbtRelations(graph: Graph, node: CanonicalNode, selectedId: string) {
  return indexDbtOrigins(graph)(node, selectedId);
}
