/** Apply one Flow change to a confirmed project while preserving sibling documents and policy. */
import {
  WorkspaceGraphAuthoringDraftSchema,
  type FlowLayout,
  type WorkspaceGraphAuthoringCanvasWorkspace as Flow,
  type WorkspaceGraphAuthoringDraft as Draft,
} from '@dvt/contracts';

import {
  editRequirement,
  editStage,
  type RequirementChange,
  type StageChange,
} from '../canvasRequirementPolicy';
import { losesProducer } from '../canvasModelDefinitionUsage';
import { normalizeProjectCanvasDraft, workspaceToDraft } from '../canvasProjectCanvasLifecycle';

export type FlowChange = Readonly<{ flowId: string }> &
  (
    | Readonly<{ kind: 'save'; layout: FlowLayout }>
    | Readonly<{ kind: 'restore'; flow: Flow }>
    | RequirementChange
    | StageChange
  );

function restoredFlow(current: Flow, reviewed: Flow): Flow | null {
  if (current.canvas.id !== reviewed.canvas.id) return null;
  const { environmentId, defaultPermission, kind } = current.canvas;
  const canvas = {
    ...reviewed.canvas,
    kind,
    environmentId,
    defaultPermission,
  };
  return { ...reviewed, canvas };
}

function revisedWorkspace(
  current: Flow,
  change: FlowChange,
  activeId: string | undefined
): Flow | null {
  if (change.kind === 'restore') return restoredFlow(current, change.flow);
  if (change.flowId !== activeId) return null;
  if (change.kind === 'requirement' || change.kind === 'stage') {
    const canvas =
      change.kind === 'stage'
        ? editStage(current.canvas, change)
        : editRequirement(current.canvas, change);
    return canvas ? { ...current, canvas } : null;
  }
  return { ...current, canvas: { ...current.canvas, layout: change.layout } };
}

export function reviseFlow(
  confirmed: Draft,
  nodePositions: Draft['nodePositions'],
  change: FlowChange
): Draft | null {
  const { canvases = [], activeCanvasId } = normalizeProjectCanvasDraft({
    ...confirmed,
    nodePositions,
  });
  const current = canvases.find(({ canvas }) => canvas.id === change.flowId);
  if (!current) return null;
  const next = revisedWorkspace(current, change, activeCanvasId);
  if (!next) return null;
  const workspaces = canvases.map((flow) => (flow === current ? next : flow));
  if (change.kind === 'restore' && losesProducer(current, workspaces)) return null;
  const active = workspaces.find(({ canvas }) => canvas.id === activeCanvasId);
  if (!active) return null;
  const result = WorkspaceGraphAuthoringDraftSchema.safeParse(workspaceToDraft(active, workspaces));
  return result.success ? result.data : null;
}
