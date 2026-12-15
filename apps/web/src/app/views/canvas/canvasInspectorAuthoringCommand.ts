/** Owned concern: apply validated route-owned Inspector drafts back into the Canvas draft aggregate. */
import { applyCanvasModelIconPreference } from './canvasModelIdentity';
import { localPublication } from './canvasInstancePublication';
import { canvasDraftSession, type CanvasDraftSession } from './canvasDraftSession';
import {
  applyCanvasInspectorNodeDraft,
  hasCanvasInspectorNodeDraftChanges,
  validateCanvasInspectorNodeDraft,
} from './canvasInspectorAuthoringModel';
import type {
  CanvasInspectorNodeDraft,
  CanvasInspectorNodeDraftApplyResult,
  CanvasInspectorNodeDraftInputChanges,
} from './canvasInspectorAuthoring.types';
import { resolveCanvasDraftNodes } from './canvasDraftNodeCatalog';
import type { CanonicalNode } from '../../types/canonical';
import type { WorkspaceScope } from '../../ports/sessionContext';
import { workspaceNodeDefinitionId } from '@dvt/contracts';
import { modelOutputDependencyRejection } from './canvasModelOutputDependencyPolicy';
import { bindCanvasInputField } from './canvasInputBindingAuthoring';
import type { PluginPortMap } from '../../plugins/contracts/ConnectionRules';
import { admitCanvasModelCopiesToSession } from './canvasModelCompositionCandidate';
import type { ObserveCanvasDbtOutput } from '../../ports/dbtSelectedModelAnalysis';

export function applyCanvasInspectorNodeDraftToSession(args: {
  draftSession: CanvasDraftSession;
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>;
  node: CanonicalNode;
  draft: CanvasInspectorNodeDraft;
  workspaceScope: WorkspaceScope;
}): CanvasInspectorNodeDraftApplyResult {
  const { canonicalNodesById, draftSession, draft, workspaceScope } = args;
  const nodes = resolveCanvasDraftNodes(draftSession, canonicalNodesById);
  // Only a catalog input can be edited without being placed on the Canvas.
  const node =
    nodes.find((current) => current.id === args.node.id) ??
    (args.node.role === 'input' ? args.node : undefined);
  if (!node) return { outcome: 'rejected', reason: 'node_unavailable' };
  const edges = draftSession.workingSet.visibleEdges.map((edge, index) => ({
    id: `draft-edge-${index}`,
    sourceId: edge.sourceId,
    targetId: edge.targetId,
    relation: 'lineage' as const,
    ...(edge.executionGate == null ? {} : { executionGate: edge.executionGate }),
  }));

  if (!hasCanvasInspectorNodeDraftChanges(node, draft)) return { outcome: 'no_changes' };

  const errors = validateCanvasInspectorNodeDraft(draft, { node, nodes, edges, workspaceScope });
  if (Object.keys(errors).length > 0)
    return { outcome: 'rejected', reason: 'invalid_draft', errors };

  const updated = localPublication(
    node,
    draft,
    applyCanvasInspectorNodeDraft(node, draft, workspaceScope)
  );
  if (!updated) return { outcome: 'rejected', reason: 'invalid_draft' };
  const dependencyRejection = modelOutputDependencyRejection({
    node,
    candidate: updated,
    nodes,
    edges,
  });
  if (dependencyRejection != null) return dependencyRejection;
  return commitInspectorDraft(draftSession, canonicalNodesById, draft.modelIcon, updated);
}

function commitInspectorDraft(
  draftSession: CanvasDraftSession,
  canonicalNodesById: ReadonlyMap<string, CanonicalNode>,
  icon: CanvasInspectorNodeDraft['modelIcon'],
  updated: CanonicalNode
): CanvasInspectorNodeDraftApplyResult {
  const definitionId = workspaceNodeDefinitionId(updated);
  const definition =
    definitionId == null
      ? null
      : (draftSession.localNodeCatalog?.[definitionId] ?? canonicalNodesById.get(definitionId));
  const nextSession =
    definition == null
      ? draftSession
      : canvasDraftSession.workingSet.updateNodeDefinition(
          draftSession,
          // Identity is shared. A local Read or publication must stay on the instance.
          icon == null ? definition : applyCanvasModelIconPreference(definition, icon)
        );
  return {
    outcome: 'applied',
    draftSession: canvasDraftSession.workingSet.updateNodeDefinition(nextSession, updated),
  };
}

type InspectorDraftWithInputs = Parameters<typeof applyCanvasInspectorNodeDraftToSession>[0] &
  Readonly<{
    changes: CanvasInspectorNodeDraftInputChanges;
    editable: boolean;
    pluginPorts?: PluginPortMap;
    observeOutput?: ObserveCanvasDbtOutput;
  }>;

function prepareInspectorModelCopies(args: InspectorDraftWithInputs): CanvasDraftSession | null {
  const { modelCopies } = args.changes;
  if (modelCopies == null || modelCopies.length === 0) return args.draftSession;
  if (args.pluginPorts == null) return null;
  try {
    return admitCanvasModelCopiesToSession({
      draftSession: args.draftSession,
      canonicalNodesById: args.canonicalNodesById,
      copies: modelCopies,
      targetId: args.node.id,
      pluginPorts: args.pluginPorts,
    });
  } catch {
    return null;
  }
}

async function bindInspectorDraftInputs(
  args: InspectorDraftWithInputs,
  initial: CanvasDraftSession
): Promise<CanvasDraftSession | null> {
  const { signal } = args.changes;
  const additions = new Map(
    args.changes.inputAdditions.map((source) => [
      JSON.stringify([source.nodeId, source.columnId]),
      source,
    ])
  );
  let candidate = initial;
  for (const source of additions.values()) {
    const result = await bindCanvasInputField({
      draftSession: candidate,
      canonicalNodesById: args.canonicalNodesById,
      target: { nodeId: args.node.id },
      source,
      editable: args.editable,
      observeOutput: args.observeOutput,
      signal,
    });
    signal?.throwIfAborted();
    if (result.outcome === 'rejected') return null;
    candidate = result.draftSession;
  }
  return candidate;
}

/** Build the edge and node changes privately; the route owns the single CAS publication. */
export async function applyCanvasInspectorNodeDraftWithInputsToSession(
  args: InspectorDraftWithInputs
): Promise<CanvasInspectorNodeDraftApplyResult> {
  if (!args.editable) return { outcome: 'rejected', reason: 'node_unavailable' };
  args.changes.signal?.throwIfAborted();
  const withCopies = prepareInspectorModelCopies(args);
  if (withCopies == null) return { outcome: 'rejected', reason: 'invalid_draft' };
  const candidate = await bindInspectorDraftInputs(args, withCopies);
  args.changes.signal?.throwIfAborted();
  if (candidate == null) return { outcome: 'rejected', reason: 'invalid_draft' };
  return applyPreparedInspectorDraft(args, candidate);
}

function applyPreparedInspectorDraft(
  args: InspectorDraftWithInputs,
  candidate: CanvasDraftSession
): CanvasInspectorNodeDraftApplyResult {
  if (!candidate.workingSet.visibleNodeIds.includes(args.node.id))
    return { outcome: 'rejected', reason: 'node_unavailable' };
  const result = applyCanvasInspectorNodeDraftToSession({
    ...args,
    draftSession: candidate,
  });
  return result.outcome === 'no_changes' && candidate !== args.draftSession
    ? { outcome: 'applied', draftSession: candidate }
    : result;
}
