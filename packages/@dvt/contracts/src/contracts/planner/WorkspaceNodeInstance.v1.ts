/**
 * Owned concern: resolve same-canvas node references without copying configuration authority.
 * @baseline ADR-0035: keep one governed authoring contract.
 * @decision Persist references; resolve metadata and path only for read consumers.
 * @consequence Shared edits propagate while invalid references fail closed.
 * @version 1.0.0
 */
import type { WorkspaceGraphAuthoringNode } from './WorkspaceGraphAuthoringDraft.v1.js';
import { instanceMetadata } from './WorkspaceInstancePublication.v1.js';
import {
  workspaceNodeDefinitionId,
  resolveDefinition,
} from './WorkspaceNodeInstanceReference.v1.js';
export {
  workspaceNodeDefinitionId,
  WorkspaceNodeInstanceError,
  WORKSPACE_NODE_INSTANCE_ERROR,
  validateWorkspaceNodeInstances,
} from './WorkspaceNodeInstanceReference.v1.js';

type SourceProjector<T> = (
  definition: T,
  source: T,
  binding: NonNullable<WorkspaceGraphAuthoringNode['instanceSource']>
) => WorkspaceGraphAuthoringNode['metadata'];

export function resolveWorkspaceNodeInstances<T extends WorkspaceGraphAuthoringNode>(
  nodes: readonly T[],
  projectSource?: SourceProjector<T>
): T[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return nodes.map((node) => {
    if (workspaceNodeDefinitionId(node) == null) return node;
    const definition = resolveDefinition(node, byId);
    const metadata =
      node.instanceSource == null
        ? definition.metadata
        : projectBoundSource(
            definition,
            byId.get(node.instanceSource.nodeId),
            node.instanceSource,
            projectSource
          );
    return {
      ...node,
      metadata: instanceMetadata(metadata, node.instancePublication),
      path: definition.path,
    };
  });
}

// A reader without a binding policy must never expose the default SQL for an overridden instance.
function projectBoundSource<T extends WorkspaceGraphAuthoringNode>(
  definition: T,
  source: T | undefined,
  binding: NonNullable<WorkspaceGraphAuthoringNode['instanceSource']>,
  project: SourceProjector<T> | undefined
): WorkspaceGraphAuthoringNode['metadata'] {
  if (definition.role !== 'transform' || source?.role !== 'input') return undefined;
  return project?.(definition, source, binding);
}

function indexInputs<T extends Readonly<{ targetId: string }>>(
  edges: readonly T[]
): Map<string, T[]> {
  const incoming = new Map<string, T[]>();
  for (const edge of edges) {
    const inputs = incoming.get(edge.targetId);
    if (inputs) inputs.push(edge);
    else incoming.set(edge.targetId, [edge]);
  }
  return incoming;
}

/** Inherit definition input context for queries; never persist or draw these edges. */
export function projectWorkspaceNodeInstanceEdges<
  T extends Readonly<{ sourceId: string; targetId: string; id?: string }>,
>(nodes: readonly WorkspaceGraphAuthoringNode[], edges: readonly T[]): T[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const result = [...edges];
  const incoming = indexInputs(edges);
  const edgeIds = new Set(edges.flatMap((edge) => (edge.id == null ? [] : [edge.id])));
  for (const node of nodes) {
    if (node.role !== 'transform' || workspaceNodeDefinitionId(node) == null) continue;
    const definition = resolveDefinition(node, byId);
    if (incoming.has(node.id)) continue;
    const inputs = incoming.get(definition.id) ?? [];
    if (node.instanceSource && inputs.length !== 1) continue;
    result.push(...inputs.map((edge) => instanceEdge(edge, node, edgeIds)));
  }
  return result;
}

function instanceEdge<T extends Readonly<{ sourceId: string; targetId: string; id?: string }>>(
  edge: T,
  node: WorkspaceGraphAuthoringNode,
  ids: Set<string>
): T {
  const projected = {
    ...edge,
    sourceId: node.instanceSource?.nodeId ?? edge.sourceId,
    targetId: node.id,
  };
  if (edge.id == null) return projected;
  const prefix = `instance_edge_${node.id}_${edge.id}`;
  let id = prefix;
  let ordinal = 2;
  while (ids.has(id)) id = `${prefix}_${ordinal++}`;
  ids.add(id);
  return { ...projected, id };
}
