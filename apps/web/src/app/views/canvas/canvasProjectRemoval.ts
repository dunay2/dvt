/** Plan project changes without publishing them to an editing session before acknowledgement. */
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';
import { projectWorkspaceGraphAuthoringDraftSemanticGraph } from '../../services/workspace/workspaceGraphDraftProjection';
import {
  describeDefinitions,
  removeConfirmedDefinition,
  type DefinitionRemovalDetails,
} from './canvasDefinitionRemoval';
import { canPersistWorkspaceGraphAuthoringDraft } from './canvasDraftAuthoring';
import {
  buildCurrentDraftPayload,
  isCurrentDraftProjectable,
} from './canvasDraftLifecycleSnapshot';
import type { CanvasAuthoringDraftRecord } from './canvasDraftReadModel';
import type { CanvasDraftSession } from './canvasDraftSession.types';
import {
  describeFlowRemoval,
  removeConfirmedFlow,
  type FlowRemovalDetails,
} from './canvasProjectFlowRemoval';

export type ProjectRemovalTarget = FlowRemovalDetails | DefinitionRemovalDetails;
export type ProjectRemoval = Readonly<{
  ownerId: string;
  details: FlowRemovalDetails;
  definitions: ReadonlyMap<string, DefinitionRemovalDetails>;
  execute: (confirmation: ProjectRemovalTarget) => Promise<boolean>;
}>;

export type RemovalRequest = Readonly<{
  confirmation: ProjectRemovalTarget;
  session?: CanvasDraftSession;
}>;

export function describeProjectRemoval(
  record: CanvasAuthoringDraftRecord | null
): Pick<ProjectRemoval, 'details' | 'definitions'> | null {
  if (!record) return null;
  const details = describeFlowRemoval(record);
  return details ? { details, definitions: describeDefinitions(record) } : null;
}

export function projectRemovalDraft(
  record: CanvasAuthoringDraftRecord,
  current: WorkspaceGraphAuthoringDraft,
  { confirmation, session }: RemovalRequest
): WorkspaceGraphAuthoringDraft | null {
  const flowId = 'flowId' in confirmation ? confirmation.flowId : confirmation.id;
  if (current.activeCanvasId !== flowId) return null;
  if (!('flowId' in confirmation)) return removeConfirmedFlow(record, confirmation);
  if (!session) return null;
  if (session.baseline.record?.revision !== record.revision) return null;
  const proposed = removeConfirmedDefinition(session, confirmation);
  return proposed ? projectRetainedDraft(record, current, proposed) : null;
}

function projectRetainedDraft(
  record: CanvasAuthoringDraftRecord,
  current: WorkspaceGraphAuthoringDraft,
  proposed: CanvasDraftSession
): WorkspaceGraphAuthoringDraft | null {
  const draft = buildCurrentDraftPayload(
    current.nodePositions,
    proposed,
    { canvas: current.canvas, baseline: record.draft },
    projectWorkspaceGraphAuthoringDraftSemanticGraph(current)
  );
  if (!isCurrentDraftProjectable(draft, proposed)) return null;
  return canPersistWorkspaceGraphAuthoringDraft(draft) ? draft : null;
}
