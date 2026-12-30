/** Transform a confirmed document selection or deletion into a guarded project write. */
import { createBrowserIdempotencyKey } from '../../services/idempotency/createBrowserIdempotencyKey';
import type { CanvasProjectCanvasLifecycleCommandDto } from './canvasDraftLifecycle.types';
import { projectRemovalDraft, type RemovalRequest } from './canvasProjectRemoval';
import { buildDraftWithSelectedProjectCanvas } from './canvasProjectCanvasLifecycle';
import {
  executeProjectCanvasDraftSave,
  confirmedProjectRecord,
  resolveExpectedRevision,
  type SaveGraphDraftInput,
} from './canvasProjectDraftWrite';

export async function executeSelectCanvasDocumentCommand(
  args: CanvasProjectCanvasLifecycleCommandDto & {
    canvasId: string;
    requiredModelId?: string | undefined;
  }
): Promise<boolean> {
  const expectedRevision = resolveExpectedRevision(args);
  const draft =
    expectedRevision == null
      ? null
      : buildDraftWithSelectedProjectCanvas({
          currentDraft: args.currentDraftPayload,
          canvasId: args.canvasId,
          requiredModelId: args.requiredModelId,
        });

  const revision = await executeProjectCanvasDraftSave(
    args,
    draft == null
      ? null
      : {
          expectedRevision,
          idempotencyKey: createBrowserIdempotencyKey('canvas-draft'),
          draft,
        }
  );
  return revision !== null;
}

function confirmedRemoval(
  args: CanvasProjectCanvasLifecycleCommandDto & RemovalRequest
): SaveGraphDraftInput | null {
  const { confirmation } = args;
  const record = confirmedProjectRecord(args, confirmation.revision);
  if (!record) return null;
  const draft = projectRemovalDraft(record, args.currentDraftPayload, args);
  if (!draft) return null;
  return {
    draft,
    expectedRevision: confirmation.revision,
    idempotencyKey: createBrowserIdempotencyKey('canvas-draft'),
  };
}

export async function executeDeleteCanvasDocumentCommand(
  args: CanvasProjectCanvasLifecycleCommandDto &
    RemovalRequest & {
      stillCurrent: () => boolean;
    }
): Promise<boolean> {
  if (!args.stillCurrent()) return false;
  const saved = await executeProjectCanvasDraftSave(
    args,
    confirmedRemoval(args),
    args.stillCurrent
  );
  if (saved && args.confirmation.warehouseSources) {
    await args.draftQueryCache.refreshWorkspaceFilesAfterSourceRemoval();
  }
  return saved !== null;
}
