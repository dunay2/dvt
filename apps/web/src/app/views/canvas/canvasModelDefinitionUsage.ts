/** Owned concern: read all live placements, dependencies and sibling-Canvas uses before definition disposal. */
import {
  effectivePublicationRequirements,
  workspaceNodeDefinitionId,
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceGraphAuthoringCanvasWorkspace as Flow,
} from '@dvt/contracts';
import { projectAuthoringNodeToCanonical } from '../../services/workspace/workspaceGraphDraftProjection';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasDraftSession } from './canvasDraftSession.types';
import { semanticConsumers } from './canvasDefinitionConsumers';

export function readCanvasModelDefinitions(session: CanvasDraftSession): CanonicalNode[] {
  const saved = session.baseline.record?.draft.nodes.map(projectAuthoringNodeToCanonical) ?? [];
  return [
    ...new Map(
      [...saved, ...Object.values(session.localNodeCatalog ?? {})].map((node) => [node.id, node])
    ).values(),
  ];
}

function hasSemanticConsumer(nodes: readonly CanonicalNode[], ids: ReadonlySet<string>): boolean {
  try {
    const consumers = semanticConsumers(nodes);
    return [...ids].some((id) => consumers.has(id));
  } catch {
    return true;
  }
}

function collectConsumerNames(
  flow: WorkspaceGraphAuthoringDraft,
  uses: Map<string, string>,
  sibling?: string
): void {
  const names = new Map<string, string>();
  const nodes = flow.nodes.map(projectAuthoringNodeToCanonical);
  for (const [id, name] of semanticConsumers(nodes)) uses.set(id, sibling ?? name);
  for (const node of nodes) {
    const name = sibling ?? node.name;
    names.set(node.id, name);
    const definition = workspaceNodeDefinitionId(node);
    if (definition) uses.set(definition, name);
    if (sibling) uses.set(node.id, sibling);
  }
  collectFlowReferences(flow, uses, names, sibling);
}

function collectFlowReferences(
  flow: WorkspaceGraphAuthoringDraft,
  uses: Map<string, string>,
  names: ReadonlyMap<string, string>,
  sibling?: string
): void {
  const prerequisites = (effectivePublicationRequirements(flow.canvas) ?? []).flatMap((rule) =>
    rule.requires.map((sourceId) => ({ sourceId, targetId: rule.publicationId }))
  );
  for (const edge of [...flow.edges, ...prerequisites]) {
    uses.set(edge.sourceId, sibling ?? names.get(edge.targetId) ?? edge.targetId);
    if (sibling) uses.set(edge.targetId, sibling);
  }
  if (!sibling) return;
  for (const id of flow.nodeIds) uses.set(id, sibling);
}

/** Build only on a saved revision. An unreadable graph cannot prove an object is unused. */
export function projectConsumerNames(
  draft: WorkspaceGraphAuthoringDraft
): ReadonlyMap<string, string> | null {
  const uses = new Map<string, string>();
  try {
    collectConsumerNames(draft, uses);
    for (const other of draft.canvases ?? []) {
      if (other.canvas.id !== draft.activeCanvasId)
        collectConsumerNames(other, uses, other.canvas.title);
    }
    return uses;
  } catch {
    return null;
  }
}

function referencesRemovedNode(flow: Flow, lost: ReadonlySet<string>): boolean {
  const uses = new Map<string, string>();
  try {
    collectConsumerNames(flow, uses, flow.canvas.title);
    return [...lost].some((id) => uses.has(id));
  } catch {
    return true;
  }
}

export function losesProducer(active: Flow, remaining: Flow[]): boolean {
  const lost = new Set(active.nodes.map((node) => node.id));
  for (const flow of remaining) for (const node of flow.nodes) lost.delete(node.id);
  return lost.size > 0 && remaining.some((flow) => referencesRemovedNode(flow, lost));
}

function usedInAnotherCanvas(session: CanvasDraftSession, id: string): boolean {
  const draft = session.baseline.record?.draft;
  const activeId = draft?.activeCanvasId ?? draft?.canvas.id;
  const lost = new Set([id]);
  return (
    draft?.canvases?.some(
      (flow) => flow.canvas.id !== activeId && referencesRemovedNode(flow, lost)
    ) === true
  );
}

export function hasCanvasModelDefinitionUses(
  session: CanvasDraftSession,
  nodes: readonly CanonicalNode[],
  id: string
): boolean {
  if (usedInAnotherCanvas(session, id)) return true;
  const visible = new Set(session.workingSet.visibleNodeIds);
  if (nodes.some((node) => visible.has(node.id) && workspaceNodeDefinitionId(node) === id))
    return true;
  const identities = new Set([
    id,
    ...nodes.filter((node) => workspaceNodeDefinitionId(node) === id).map((node) => node.id),
  ]);
  const edges = [
    ...(session.baseline.record?.draft.edges ?? []),
    ...session.workingSet.visibleEdges,
    ...(session.localDefinitionEdges ?? []),
  ];
  if (edges.some((edge) => identities.has(edge.sourceId) || identities.has(edge.targetId)))
    return true;
  return hasSemanticConsumer(nodes, identities);
}
