/**
 * Owned concern: map native dbt resource identities and edges to the planner's shared vocabulary.
 * @baseline ADR-0060: the project manifest owns semantics, never the projected Canvas cards.
 * @decision Only explicitly selected seeds and unit tests participate in the execution graph.
 * @consequence The target of a unit test remains visible without scheduling a write.
 * @version 1.0.0
 */
import {
  projectDbtFileOperation,
  type DbtFileOperation,
  type DbtFileOperationStepKind,
} from './DbtFileOperation.v1.js';
import type { DbtProjectGraphProjection } from './DbtProjectGraphProjection.v1.js';
import { isDbtUnitTestId } from './DbtStepSelector.v1.js';
import type { GenericGraphNodeV1, GenericGraphSourceV1 } from './ExecutionPlan.v1.js';
import { KNOWN_STEP_KINDS } from './StepKindRegistry.v1.js';

const resources = {
  model: { stepKind: KNOWN_STEP_KINDS.DBT_MODEL, role: 'transform' },
  snapshot: { stepKind: KNOWN_STEP_KINDS.DBT_SNAPSHOT, role: 'transform' },
  test: { stepKind: KNOWN_STEP_KINDS.DBT_TEST, role: 'check' },
  unit_test: { stepKind: KNOWN_STEP_KINDS.DBT_TEST, role: 'check' },
  seed: { stepKind: KNOWN_STEP_KINDS.DBT_SEED, role: 'input' },
} as const;

export type DbtFileStepKind =
  DbtFileOperationStepKind | (typeof resources)[keyof typeof resources]['stepKind'];

function fileNode(
  resource: DbtProjectGraphProjection['nodes'][number]
): GenericGraphNodeV1 | undefined {
  const type = resource.resourceType;
  if (!Object.hasOwn(resources, type)) return;
  const { stepKind, role } = resources[type as keyof typeof resources];
  return {
    nodeId: resource.uniqueId,
    stepKind,
    dependsOn: [],
    metadata: {
      displayName: resource.name,
      tags: { kind: `dbt:${type}`, pluginId: 'dbt', role },
    },
  };
}

// Ephemeral models compile inside consumers. They remain visible in the manifest
// but dbt does not emit a run receipt for them. Traverse only those transparent edges.
function executableParents(
  id: string,
  parents: ReadonlyMap<string, Set<string>>,
  inline: ReadonlySet<string>
): string[] {
  const pending = new Set(parents.get(id));
  const result: string[] = [];
  for (const candidate of pending) {
    if (inline.has(candidate)) {
      for (const parent of parents.get(candidate) ?? []) pending.add(parent);
    } else result.push(candidate);
  }
  return result.sort();
}

function fileSteps(
  projection: Pick<DbtProjectGraphProjection, 'nodes' | 'edges'>
): GenericGraphNodeV1[] {
  const inline = new Set(
    projection.nodes
      .filter((node) => node.resourceType === 'model' && node.materialized === 'ephemeral')
      .map((node) => node.uniqueId)
  );
  const nodes = new Map<string, GenericGraphNodeV1>();
  const parents = new Map<string, Set<string>>();
  for (const resource of projection.nodes) {
    const node = fileNode(resource);
    if (node) nodes.set(node.nodeId, node);
  }
  for (const { sourceUniqueId, targetUniqueId } of projection.edges) {
    if (isDbtUnitTestId(targetUniqueId)) continue;
    if (!nodes.has(sourceUniqueId) || !nodes.has(targetUniqueId)) continue;
    const incoming = parents.get(targetUniqueId) ?? new Set<string>();
    incoming.add(sourceUniqueId);
    parents.set(targetUniqueId, incoming);
  }
  return [...nodes.keys()]
    .filter((id) => !inline.has(id))
    .sort()
    .map((id) => ({ ...nodes.get(id)!, dependsOn: executableParents(id, parents, inline) }));
}

export function projectDbtFileExecutionGraph(
  projection: Pick<DbtProjectGraphProjection, 'nodes' | 'edges'>,
  operation?: DbtFileOperation
): GenericGraphSourceV1 {
  const steps = fileSteps(projection);
  return {
    kind: 'generic-graph-v1',
    sourceFamily: 'dbt',
    sourceVersion: '1.0',
    nodes: operation ? projectDbtFileOperation(projection.nodes, steps, operation) : steps,
  };
}

function needsExplicitSelection(node: GenericGraphNodeV1): boolean {
  return node.stepKind === KNOWN_STEP_KINDS.DBT_SEED || isDbtUnitTestId(node.nodeId);
}

export function eligibleDbtFileNodes(
  graph: GenericGraphSourceV1,
  requestedIds: readonly string[]
): readonly GenericGraphNodeV1[] {
  const requested = new Set(requestedIds);
  const excluded = new Set(
    graph.nodes
      .filter((node) => needsExplicitSelection(node) && !requested.has(node.nodeId))
      .map((node) => node.nodeId)
  );
  if (!excluded.size) return graph.nodes;
  return graph.nodes
    .filter((node) => !excluded.has(node.nodeId))
    .map((node) => ({
      ...node,
      dependsOn: node.dependsOn.filter((id) => !excluded.has(id)),
    }));
}
