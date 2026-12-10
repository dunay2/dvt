/** Admit a terminal Model, its optional output and its connected provider inputs. */
import { readWorkspaceDbtModelReference } from '@dvt/contracts';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import { hasValidProjectionSources } from './canvasDvtPreviewSourceAdmission';

export type TerminalProjectionClosure = {
  readonly root: CanonicalNode;
  readonly sources: readonly CanonicalNode[];
  readonly transform: CanonicalNode;
  readonly edges: readonly CanonicalEdge[];
};

export function resolveTerminalProjectionClosure(
  root: CanonicalNode,
  nodesById: ReadonlyMap<string, CanonicalNode>,
  edges: readonly CanonicalEdge[]
): TerminalProjectionClosure | null {
  const terminal = resolveTerminalTransform(root, nodesById, edges);
  if (terminal == null) return null;
  const { transform, sinkEdges } = terminal;
  const incoming = edges
    .filter((edge) => edge.targetId === transform.id)
    .sort((a, b) => a.id.localeCompare(b.id));
  const sources = resolveTerminalSources(transform, incoming, nodesById);
  if (sources == null) return null;
  if (!hasValidProjectionSources(transform, sources)) return null;
  return {
    sources,
    transform,
    root,
    edges: [...incoming, ...sinkEdges].sort((a, b) => a.id.localeCompare(b.id)),
  };
}

function resolveTerminalTransform(
  root: CanonicalNode,
  nodesById: ReadonlyMap<string, CanonicalNode>,
  edges: readonly CanonicalEdge[]
) {
  if (edges.some((edge) => edge.sourceId === root.id)) return null;
  let sinkEdges: readonly CanonicalEdge[] = [];
  let transform: CanonicalNode | undefined = root;
  if (isProjectionSink(root)) {
    sinkEdges = edges.filter((edge) => edge.targetId === root.id);
    if (sinkEdges.length !== 1) return null;
    const sinkEdge = sinkEdges[0]!;
    if (sinkEdge.relation !== 'lineage') return null;
    transform = nodesById.get(sinkEdge.sourceId);
  }
  if (!isTerminalTransform(transform, edges, sinkEdges[0]?.id)) return null;
  return { transform, sinkEdges };
}

function isTerminalTransform(
  transform: CanonicalNode | undefined,
  edges: readonly CanonicalEdge[],
  sinkEdgeId: string | undefined
): transform is CanonicalNode {
  if (transform == null) return false;
  // The semantic authority reader validates the DVT plugin identity.
  if (transform.kind !== 'dvt:transform') return false;
  if (transform.role !== 'transform') return false;
  return !edges.some((edge) => edge.sourceId === transform.id && edge.id !== sinkEdgeId);
}

function resolveTerminalSources(
  transform: CanonicalNode,
  incoming: readonly CanonicalEdge[],
  nodesById: ReadonlyMap<string, CanonicalNode>
): CanonicalNode[] | null {
  if (readWorkspaceDbtModelReference(transform) != null) return null;
  if (incoming.some((edge) => edge.relation !== 'lineage')) return null;
  const sources = incoming.map((edge) => nodesById.get(edge.sourceId)).filter(isProjectionSource);
  if (sources.length !== incoming.length) return null;
  if (new Set(sources.map((source) => source.id)).size !== sources.length) return null;
  return sources.sort((a, b) => a.id.localeCompare(b.id));
}

function isProjectionSource(source: CanonicalNode | undefined): source is CanonicalNode {
  if (source == null) return false;
  if (source.kind === 'dvt:source' && source.role === 'input') {
    if (['dvt', 'dvt.warehouse-source'].includes(source.pluginId)) return true;
  }
  return readWorkspaceDbtModelReference(source) != null;
}

function isProjectionSink(node: CanonicalNode): boolean {
  return node.pluginId === 'dvt' && node.kind === 'dvt:sink' && node.role === 'output';
}
