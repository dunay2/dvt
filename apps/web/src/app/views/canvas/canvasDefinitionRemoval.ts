/** Determine the impact of retiring a saved native definition independently of its placement. */
import { workspaceNodeDefinitionId } from '@dvt/contracts';
import { projectAuthoringNodeToCanonical } from '../../services/workspace/workspaceGraphDraftProjection';
import type { CanonicalNode } from '../../types/canonical';
import { excludeCanvasDefinition } from './canvasDraftDefinitionRemoval';
import type { CanvasAuthoringDraftRecord } from './canvasDraftReadModel';
import { canvasDraftSession, type CanvasDraftSession } from './canvasDraftSession';
import { projectConsumerNames } from './canvasModelDefinitionUsage';
import { canOpenCanvasRelationalTreeWorkbench } from './canvasModelEligibility';

export type DefinitionRemovalDetails = Readonly<{
  id: string;
  title: string;
  flowId: string;
  flowTitle: string;
  revision: string;
  kind: 'model' | 'source';
  incoming: number;
  warehouseSources: boolean;
  blocked: 'dependency' | 'unreadable' | null;
  consumer: string | null;
}>;

function ownedKind(node: CanonicalNode): DefinitionRemovalDetails['kind'] | null {
  if (workspaceNodeDefinitionId(node) != null || node.metadata?.authority === 'dbt-project-files')
    return null;
  if (!node.path && canOpenCanvasRelationalTreeWorkbench(node)) return 'model';
  if (node.role !== 'input' || node.kind !== 'dvt:source') return null;
  return node.pluginId === 'dvt' || node.pluginId === 'dvt.warehouse-source' ? 'source' : null;
}

function uniqueFlow(draft: CanvasAuthoringDraftRecord['draft']): string | null {
  const { activeCanvasId, canvas, canvases = [], nodes } = draft;
  if (!activeCanvasId || canvas.id !== activeCanvasId) return null;
  if (canvases.filter((flow) => flow.canvas.id === activeCanvasId).length !== 1) return null;
  return new Set(nodes.map((node) => node.id)).size === nodes.length ? activeCanvasId : null;
}

export function describeDefinitions({
  draft,
  revision,
}: CanvasAuthoringDraftRecord): ReadonlyMap<string, DefinitionRemovalDetails> {
  const entries = new Map<string, DefinitionRemovalDetails>();
  const flowId = uniqueFlow(draft);
  if (!flowId) return entries;
  const uses = projectConsumerNames(draft);
  const links = new Map<string, number>();
  for (const { targetId } of draft.edges) links.set(targetId, (links.get(targetId) ?? 0) + 1);
  for (const raw of draft.nodes) {
    const node = projectAuthoringNodeToCanonical(raw);
    const kind = ownedKind(node);
    if (!kind) continue;
    const consumer = uses?.get(node.id) ?? null;
    entries.set(node.id, {
      id: node.id,
      title: node.name,
      kind,
      revision,
      flowId,
      flowTitle: draft.canvas.title,
      incoming: links.get(node.id) ?? 0,
      warehouseSources: node.pluginId === 'dvt.warehouse-source',
      consumer,
      blocked: uses === null ? 'unreadable' : consumer == null ? null : 'dependency',
    });
  }
  return entries;
}

export function removeConfirmedDefinition(
  session: CanvasDraftSession,
  confirmation: DefinitionRemovalDetails
): CanvasDraftSession | null {
  const { record } = session.baseline;
  if (session.syncState !== 'editing') return null;
  if (!record || session.draftRevision !== record.revision) return null;
  const current = describeDefinitions(record).get(confirmation.id);
  if (!current || current.blocked) return null;
  const fields = Object.keys(current) as (keyof DefinitionRemovalDetails)[];
  if (fields.some((key) => current[key] !== confirmation[key])) return null;
  const removed = canvasDraftSession.workingSet.removeNode(session, current.id);
  return excludeCanvasDefinition(removed, current.id);
}
