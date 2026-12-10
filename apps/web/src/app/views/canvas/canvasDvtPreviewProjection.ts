/** Owned concern: derive the bounded protected DVT Preview intent from Canvas state. */
import {
  isWorkspaceGraphAuthoringEdgeEffectivelyExecutable,
  parseExecutionSelection,
  type ExecutionSelection,
  resolveWorkspaceNodeInstances,
  projectWorkspaceNodeInstanceEdges,
} from '@dvt/contracts';

import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { CanvasExecutionSelectionIntent } from '../../types/canvasExecutionSelection';
import { toCanvasAuthoringSerializableValue } from './canvasAuthoringMetadata';
import {
  resolveTerminalTransform,
  resolveTerminalSources,
  type TerminalProjectionClosure,
} from './canvasDvtPreviewTerminal';
import { hasValidProjectionSources } from './canvasDvtPreviewSourceAdmission';

export type ProtectedDvtPreviewProjection =
  | {
      readonly ok: true;
      readonly selection: ExecutionSelection;
      readonly selectedRoot: Readonly<Pick<CanonicalNode, 'id' | 'name'>>;
      readonly selectionMode: 'explicit';
      readonly requestedRootNodeIds: readonly string[];
      readonly derivedDependencyNodeIds: readonly string[];
      readonly scopedNodeIds: readonly string[];
      readonly draftSignature: string;
    }
  | {
      readonly ok: false;
      readonly cause: 'graph_authority_unavailable';
    }
  | {
      readonly ok: false;
      readonly cause: 'protected_path_required';
      readonly outputCandidates?: readonly Readonly<Pick<CanonicalNode, 'id' | 'name'>>[];
    };

function buildDraftSignature(
  canvasId: string,
  closure: TerminalProjectionClosure,
  selection: ExecutionSelection
): string {
  return JSON.stringify(
    toCanvasAuthoringSerializableValue({
      canvasId,
      selection,
      nodes: [
        ...closure.sources,
        closure.transform,
        ...(closure.root === closure.transform ? [] : [closure.root]),
      ].sort((left, right) => left.id.localeCompare(right.id)),
      edges: closure.edges,
    })
  );
}

export function buildProtectedDvtPreviewProjection(args: {
  readonly canvasId: string | null;
  readonly canonicalNodes: readonly CanonicalNode[];
  readonly canonicalEdges: readonly CanonicalEdge[];
  readonly selectionIntent: CanvasExecutionSelectionIntent;
  readonly workspaceNodeIds: readonly string[];
}): ProtectedDvtPreviewProjection {
  if (args.canvasId === null) {
    return { ok: false, cause: 'graph_authority_unavailable' };
  }

  const workspaceNodeIds = new Set(
    args.workspaceNodeIds.length > 0
      ? args.workspaceNodeIds
      : args.canonicalNodes.map((node) => node.id)
  );
  let projection: ReturnType<typeof projectProtectedPreviewGraph>;
  try {
    projection = projectProtectedPreviewGraph(args, workspaceNodeIds);
  } catch {
    return { ok: false, cause: 'protected_path_required' };
  }
  const { nodes, nodesById, edges } = projection;
  const candidates = selectTerminalProjectionCandidates(args.selectionIntent, nodes, nodesById);
  const closures = admitTerminalClosures(candidates, nodesById, edges);
  if (closures.length === 1) return buildProtectedPreviewSelection(args.canvasId, closures[0]!);
  const choices =
    args.selectionIntent.mode === 'workspace'
      ? closures
      : admitTerminalClosures(
          selectTerminalProjectionCandidates({ mode: 'workspace', nodeIds: [] }, nodes, nodesById),
          nodesById,
          edges
        );
  return {
    ok: false,
    cause: 'protected_path_required',
    ...(choices.length === 0
      ? {}
      : { outputCandidates: choices.map(({ root: { id, name } }) => ({ id, name })) }),
  };
}

function selectTerminalProjectionCandidates(
  intent: CanvasExecutionSelectionIntent,
  nodes: readonly CanonicalNode[],
  nodesById: ReadonlyMap<string, CanonicalNode>
): readonly CanonicalNode[] {
  if (intent.mode === 'explicit') {
    if (intent.nodeIds.length !== 1) return [];
    const candidate = nodesById.get(intent.nodeIds[0] ?? '');
    return candidate === undefined ? [] : [candidate];
  }
  return nodes.filter(
    (node) =>
      (node.kind === 'dvt:transform' && node.role === 'transform') ||
      (node.kind === 'dvt:sink' && node.role === 'output')
  );
}

function projectProtectedPreviewGraph(
  args: Pick<
    Parameters<typeof buildProtectedDvtPreviewProjection>[0],
    'canonicalNodes' | 'canonicalEdges'
  >,
  workspaceNodeIds: ReadonlySet<string>
) {
  const resolvedNodes = resolveWorkspaceNodeInstances(args.canonicalNodes);
  const contextEdges = projectWorkspaceNodeInstanceEdges(resolvedNodes, args.canonicalEdges);
  const nodes = resolvedNodes.filter((node) => workspaceNodeIds.has(node.id));
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const edges = contextEdges.filter(
    (edge) =>
      workspaceNodeIds.has(edge.sourceId) &&
      workspaceNodeIds.has(edge.targetId) &&
      isWorkspaceGraphAuthoringEdgeEffectivelyExecutable(edge)
  );
  return { nodes, nodesById, edges };
}

function resolveTerminalProjectionClosure(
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

function admitTerminalClosures(
  candidates: readonly CanonicalNode[],
  nodesById: ReadonlyMap<string, CanonicalNode>,
  edges: readonly CanonicalEdge[]
): readonly TerminalProjectionClosure[] {
  return candidates
    .map(function admitCandidate(candidate) {
      try {
        return resolveTerminalProjectionClosure(candidate, nodesById, edges);
      } catch {
        return null;
      }
    })
    .filter((closure): closure is TerminalProjectionClosure => closure !== null);
}

function buildProtectedPreviewSelection(
  canvasId: string,
  closure: TerminalProjectionClosure
): Extract<ProtectedDvtPreviewProjection, { ok: true }> {
  const selection = parseExecutionSelection({
    mode: 'upstream',
    nodeIds: [closure.root.id],
  });
  const dependencies = [
    ...closure.sources.map((source) => source.id),
    ...(closure.root === closure.transform ? [] : [closure.transform.id]),
  ].sort();
  return {
    ok: true,
    selection,
    selectedRoot: { id: closure.root.id, name: closure.root.name },
    selectionMode: 'explicit',
    requestedRootNodeIds: [closure.root.id],
    derivedDependencyNodeIds: dependencies,
    scopedNodeIds: [...dependencies, closure.root.id].sort(),
    draftSignature: buildDraftSignature(canvasId, closure, selection),
  };
}
