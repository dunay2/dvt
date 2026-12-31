/** Owned concern: derive the bounded protected DVT Preview intent from Canvas state. */
import { resolvePostgresWorkspaceNodeInstances } from '@dvt/postgres-projection';
import {
  DvtTransformResultTargetV1Schema,
  isWorkspaceGraphAuthoringEdgeEffectivelyExecutable,
  parseExecutionSelection,
  type ExecutionSelection,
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
import { readDvtNodeConfig, readDvtString } from './canvasDvtSourceAuthoring';
import { hasValidProjectionSources } from './canvasDvtPreviewSourceAdmission';

export type CanvasOutputReview = Readonly<{
  outputs: readonly Readonly<Pick<CanonicalNode, 'id' | 'name'>>[];
  selected: ReturnType<typeof describeTerminalProjection>;
}>;

export type ProtectedDvtPreviewProjection =
  | {
      readonly ok: true;
      readonly selection: ExecutionSelection;
      readonly review: CanvasOutputReview;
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
  const terminals = nodes.filter(
    (node) =>
      (node.kind === 'dvt:transform' && node.role === 'transform') ||
      (node.kind === 'dvt:sink' && node.role === 'output')
  );
  const admitted = admitTerminalClosures(terminals, nodesById, edges);
  const outputs = admitted.map(({ root: { id, name } }) => ({ id, name }));
  const chosen = selectTerminal(admitted, args.selectionIntent);
  if (chosen) return buildProtectedPreviewSelection(args.canvasId, chosen, outputs);
  return {
    ok: false,
    cause: 'protected_path_required',
    ...(outputs.length ? { outputCandidates: outputs } : {}),
  };
}

function selectTerminal(
  admitted: readonly TerminalProjectionClosure[],
  intent: CanvasExecutionSelectionIntent
) {
  if (intent.mode === 'workspace') return admitted.length === 1 ? admitted[0] : undefined;
  if (intent.nodeIds.length !== 1) return undefined;
  return admitted.find(({ root }) => root.id === intent.nodeIds[0]);
}

function projectProtectedPreviewGraph(
  args: Pick<
    Parameters<typeof buildProtectedDvtPreviewProjection>[0],
    'canonicalNodes' | 'canonicalEdges'
  >,
  workspaceNodeIds: ReadonlySet<string>
) {
  const resolvedNodes = resolvePostgresWorkspaceNodeInstances(args.canonicalNodes);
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
  closure: TerminalProjectionClosure,
  outputs: CanvasOutputReview['outputs']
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
    review: { outputs, selected: describeTerminalProjection(closure) },
    selectedRoot: { id: closure.root.id, name: closure.root.name },
    selectionMode: 'explicit',
    requestedRootNodeIds: [closure.root.id],
    derivedDependencyNodeIds: dependencies,
    scopedNodeIds: [...dependencies, closure.root.id].sort(),
    draftSignature: buildDraftSignature(canvasId, closure, selection),
  };
}

/** Only describe a configured target. Physical tables come from the persisted Preview. */
function configuredTarget({ root, transform }: TerminalProjectionClosure): string | undefined {
  const config = readDvtNodeConfig(root);
  if (root === transform) {
    const target = DvtTransformResultTargetV1Schema.safeParse(config.resultTarget);
    return target.success ? [target.data.schema, target.data.relation].join('.') : undefined;
  }
  const schema = readDvtString(config.schema);
  const table = readDvtString(config.table);
  return schema && table ? [schema, table].join('.') : undefined;
}

function describeTerminalProjection(closure: TerminalProjectionClosure) {
  return {
    id: closure.root.id,
    name: closure.root.name,
    modelId: closure.transform.id,
    model: closure.transform.name,
    sources: closure.sources.map((source) => source.name),
    target: configuredTarget(closure),
  } as const;
}
