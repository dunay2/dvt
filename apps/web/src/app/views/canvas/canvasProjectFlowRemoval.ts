/** Plan removal from a single protected project revision, preserving every surviving document. */
import { type WorkspaceGraphAuthoringDraft } from '@dvt/contracts';
import { canPersistWorkspaceGraphAuthoringDraft } from './canvasDraftAuthoring';
import type { CanvasAuthoringDraftRecord } from './canvasDraftReadModel';
import { losesProducer } from './canvasModelDefinitionUsage';
import { workspaceToDraft } from './canvasProjectCanvasLifecycle';

export type FlowRemovalDetails = Readonly<{
  id: string;
  revision: string;
  title: string;
  count: number;
  successorId: string | null;
  successorTitle: string | null;
  warehouseSources: boolean;
  blocked: 'last' | 'dependency' | null;
}>;

export type FlowRemoval = Readonly<{
  ownerId: string;
  details: FlowRemovalDetails;
  execute: (confirmation: FlowRemovalDetails) => Promise<boolean>;
}>;

function neighbours(draft: WorkspaceGraphAuthoringDraft) {
  const { activeCanvasId, canvases = [] } = draft;
  if (!activeCanvasId || activeCanvasId !== draft.canvas.id) return null;
  const ids = canvases.map((flow) => flow.canvas.id);
  if (new Set(ids).size !== ids.length) return null;
  const index = ids.indexOf(activeCanvasId);
  const active = canvases[index];
  if (!active) return null;
  return {
    active,
    remaining: canvases.filter((flow) => flow !== active),
    successor: canvases[index + 1] ?? canvases[index - 1],
  };
}

export function describeFlowRemoval(record: CanvasAuthoringDraftRecord): FlowRemovalDetails | null {
  const plan = neighbours(record.draft);
  if (!plan) return null;
  const { active, remaining, successor } = plan;
  return {
    id: active.canvas.id,
    title: active.canvas.title,
    revision: record.revision,
    count: active.nodes.length,
    warehouseSources: active.nodes.some(
      (node) => node.pluginId === 'dvt.warehouse-source' && node.kind === 'dvt:source'
    ),
    successorId: successor?.canvas.id ?? null,
    successorTitle: successor?.canvas.title ?? null,
    blocked: successor ? (losesProducer(active, remaining) ? 'dependency' : null) : 'last',
  };
}

function matchesConfirmation(current: FlowRemovalDetails, requested: FlowRemovalDetails): boolean {
  return (Object.keys(current) as (keyof FlowRemovalDetails)[]).every(
    (key) => current[key] === requested[key]
  );
}

export function removeConfirmedFlow(
  record: CanvasAuthoringDraftRecord,
  confirmation: FlowRemovalDetails
): WorkspaceGraphAuthoringDraft | null {
  const current = describeFlowRemoval(record);
  if (!current || current.blocked) return null;
  if (!matchesConfirmation(current, confirmation)) return null;
  const plan = neighbours(record.draft);
  if (!plan?.successor) return null;
  if (!canPersistWorkspaceGraphAuthoringDraft(record.draft)) return null;
  return workspaceToDraft(plan.successor, plan.remaining);
}
