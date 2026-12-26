/** Owned concern: derive the bounded protected DVT Preview intent from Canvas state. */
import { resolvePostgresWorkspaceNodeInstances } from '@dvt/postgres-projection';
import {
  DVT_POSTGRES_MAX_PUBLICATIONS,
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
  canvasId: string;
  selected: readonly ReturnType<typeof describeTerminalProjection>[];
  maxParallel: number;
}>;

export type ProtectedDvtPreviewProjection =
  | {
      readonly ok: true;
      readonly selection: ExecutionSelection;
      readonly review: CanvasOutputReview;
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

function orderedById<T extends { readonly id: string }>(values: readonly T[]): T[] {
  const unique = new Map(values.map((value) => [value.id, value]));
  return [...unique.keys()].sort().map((id) => unique.get(id)!);
}

function selectedGraph(closures: readonly TerminalProjectionClosure[]) {
  const nodes = orderedById(
    closures.flatMap(({ sources, transform, root }) => [...sources, transform, root])
  );
  const edges = orderedById(closures.flatMap((closure) => closure.edges));
  return { nodes, edges };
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
  const admitted = terminalClosures(projection);
  const outputs = admitted.map(({ root: { id, name } }) => ({ id, name }));
  const chosen = selectTerminals(admitted, args.selectionIntent);
  if (chosen) {
    return buildProtectedPreviewSelection(
      args.canvasId,
      chosen,
      outputs,
      args.selectionIntent.maxParallel ?? 1
    );
  }
  return {
    ok: false,
    cause: 'protected_path_required',
    ...(outputs.length ? { outputCandidates: outputs } : {}),
  };
}

function terminalClosures({
  nodes,
  nodesById,
  edges,
}: ReturnType<typeof projectProtectedPreviewGraph>) {
  const terminals = nodes.filter(
    (node) =>
      (node.kind === 'dvt:transform' && node.role === 'transform') ||
      (node.kind === 'dvt:sink' && node.role === 'output')
  );
  return admitTerminalClosures(terminals, nodesById, edges);
}

function acceptsLimit(maxParallel: number, count: number): boolean {
  return Number.isInteger(maxParallel) && maxParallel >= 1 && maxParallel <= count;
}

function selectTerminals(
  admitted: readonly TerminalProjectionClosure[],
  intent: CanvasExecutionSelectionIntent
): readonly TerminalProjectionClosure[] | undefined {
  const maxParallel = intent.maxParallel ?? 1;
  if (intent.mode === 'workspace') {
    return admitted.length === 1 && acceptsLimit(maxParallel, 1) ? admitted : undefined;
  }
  const ids = new Set(intent.nodeIds);
  if (!acceptsLimit(maxParallel, ids.size)) return undefined;
  if (ids.size > DVT_POSTGRES_MAX_PUBLICATIONS) return undefined;
  if (ids.size !== intent.nodeIds.length) return undefined;
  const candidates = new Map(admitted.map((closure) => [closure.root.id, closure]));
  const selected = [...ids].sort().flatMap((id) => candidates.get(id) ?? []);
  return selected.length === ids.size ? selected : undefined;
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
  closures: readonly TerminalProjectionClosure[],
  outputs: CanvasOutputReview['outputs'],
  maxParallel: number
): Extract<ProtectedDvtPreviewProjection, { ok: true }> {
  const selected = closures.map(describeTerminalProjection);
  const requestedRootNodeIds = selected.map((root) => root.id);
  const selection = parseExecutionSelection({ mode: 'upstream', nodeIds: requestedRootNodeIds });
  const graph = selectedGraph(closures);
  const scopedNodeIds = graph.nodes.map((node) => node.id);
  return {
    ok: true,
    selection,
    review: { canvasId, outputs, selected, maxParallel },
    selectionMode: 'explicit',
    requestedRootNodeIds,
    scopedNodeIds,
    derivedDependencyNodeIds: scopedNodeIds.filter((id) => !requestedRootNodeIds.includes(id)),
    draftSignature: JSON.stringify(
      toCanvasAuthoringSerializableValue({ canvasId, selection, maxParallel, ...graph })
    ),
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
