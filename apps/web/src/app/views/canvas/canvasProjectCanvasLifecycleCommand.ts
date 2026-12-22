/** Owned concern: persist project-canvas selection through protected draft CAS semantics. */
import { serializeCanvasDraftAuthoringSignature } from './canvasDraftAuthoring';
import { failedDraftStatus } from './canvasDraftSaveFailure';
import { createBrowserIdempotencyKey } from '../../services/idempotency/createBrowserIdempotencyKey';

import type { CanvasProjectCanvasLifecycleCommandDto } from './canvasDraftLifecycle.types';
import {
  applyCanvasDocumentSaveConflict,
  applyCanvasDocumentSaveSuccess,
} from './canvasCreateCanvasDocumentSaveResult';
import { removeConfirmedFlow, type FlowRemovalDetails } from './canvasProjectFlowRemoval';
import { buildDraftWithSelectedProjectCanvas } from './canvasProjectCanvasLifecycle';

type SaveGraphDraftInput = Parameters<
  CanvasProjectCanvasLifecycleCommandDto['draftRepository']['saveGraphDraft']
>[0];

function resolveExpectedRevision({
  graphDraftQuery,
  canPersistGraphDraft,
}: Pick<CanvasProjectCanvasLifecycleCommandDto, 'graphDraftQuery' | 'canPersistGraphDraft'>):
  string | null {
  if (!canPersistGraphDraft) return null;
  if (graphDraftQuery.isPending || graphDraftQuery.isError) return null;

  return graphDraftQuery.data?.record?.revision ?? null;
}

// The destination was never adopted. Only flag the current document for a transport
// failure if its own contents are unconfirmed. Access and conflict failures stay actionable.
function statusAfterSelectionFailure(args: CanvasProjectCanvasLifecycleCommandDto, error: unknown) {
  const failure = failedDraftStatus(error);
  if (failure !== 'network' && failure !== 'server') return failure;
  const signature = serializeCanvasDraftAuthoringSignature(args.currentDraftPayload);
  return signature === args.lastSavedSignatureRef.current ? 'idle' : failure;
}

async function executeProjectCanvasDraftSave(
  args: CanvasProjectCanvasLifecycleCommandDto,
  input: SaveGraphDraftInput | null,
  stillCurrent?: () => boolean
): Promise<boolean> {
  if (input == null) {
    return false;
  }

  args.invalidateInFlightSaveAttempt();
  args.setDraftSaveStatus('saving');

  try {
    const result = await args.draftRepository.saveGraphDraft(input);
    if (stillCurrent && !stillCurrent()) return false;
    if (result.outcome === 'saved') {
      applyCanvasDocumentSaveSuccess({
        result,
        draftQueryCache: args.draftQueryCache,
        setDraftSession: args.setDraftSession,
        setDraftSaveStatus: args.setDraftSaveStatus,
        lastSavedSignatureRef: args.lastSavedSignatureRef,
      });
      args.restoreLayout(result.record.draft.nodePositions);
      return true;
    }

    applyCanvasDocumentSaveConflict({
      result,
      draftQueryCache: args.draftQueryCache,
      setDraftSession: args.setDraftSession,
      setDraftSaveStatus: args.setDraftSaveStatus,
    });
  } catch (error) {
    if (!stillCurrent || stillCurrent())
      args.setDraftSaveStatus(statusAfterSelectionFailure(args, error));
  }
  return false;
}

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

  return executeProjectCanvasDraftSave(
    args,
    draft == null
      ? null
      : {
          expectedRevision,
          idempotencyKey: createBrowserIdempotencyKey('canvas-draft'),
          draft,
        }
  );
}

function confirmedRemoval(
  args: CanvasProjectCanvasLifecycleCommandDto,
  confirmation: FlowRemovalDetails
): SaveGraphDraftInput | null {
  const data = args.graphDraftQuery.data;
  if (data?.accessMode !== 'writable' || !data.record) return null;
  if (resolveExpectedRevision(args) !== confirmation.revision) return null;
  if (args.currentDraftPayload.activeCanvasId !== confirmation.id) return null;
  const signature = serializeCanvasDraftAuthoringSignature(args.currentDraftPayload);
  if (signature !== args.lastSavedSignatureRef.current) return null;
  const draft = removeConfirmedFlow(data.record, confirmation);
  if (!draft) return null;
  return {
    draft,
    expectedRevision: confirmation.revision,
    idempotencyKey: createBrowserIdempotencyKey('canvas-draft'),
  };
}

export async function executeDeleteCanvasDocumentCommand(
  args: CanvasProjectCanvasLifecycleCommandDto & {
    confirmation: FlowRemovalDetails;
    stillCurrent: () => boolean;
  }
): Promise<boolean> {
  if (!args.stillCurrent()) return false;
  const saved = await executeProjectCanvasDraftSave(
    args,
    confirmedRemoval(args, args.confirmation),
    args.stillCurrent
  );
  if (saved && args.confirmation.warehouseSources) {
    await args.draftQueryCache.refreshWorkspaceFilesAfterSourceRemoval();
  }
  return saved;
}
