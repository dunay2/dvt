/** Save confirmed project commands and publish only current replies to the authoring session. */
import { serializeCanvasDraftAuthoringSignature } from './canvasDraftAuthoring';
import { failedDraftStatus } from './canvasDraftSaveFailure';

import type { CanvasProjectCanvasLifecycleCommandDto } from './canvasDraftLifecycle.types';
import {
  applyCanvasDocumentSaveConflict,
  applyCanvasDocumentSaveSuccess,
} from './canvasCreateCanvasDocumentSaveResult';

export type SaveGraphDraftInput = Parameters<
  CanvasProjectCanvasLifecycleCommandDto['draftRepository']['saveGraphDraft']
>[0];

export function resolveExpectedRevision({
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
function statusAfterProjectFailure(args: CanvasProjectCanvasLifecycleCommandDto, error: unknown) {
  const failure = failedDraftStatus(error);
  if (failure !== 'network' && failure !== 'server') return failure;
  const signature = serializeCanvasDraftAuthoringSignature(args.currentDraftPayload);
  return signature === args.lastSavedSignatureRef.current ? 'idle' : failure;
}

export async function executeProjectCanvasDraftSave(
  args: CanvasProjectCanvasLifecycleCommandDto,
  input: SaveGraphDraftInput | null,
  stillCurrent?: () => boolean
): Promise<string | null> {
  if (input == null) {
    return null;
  }

  args.invalidateInFlightSaveAttempt();
  args.setDraftSaveStatus('saving');

  try {
    const result = await args.draftRepository.saveGraphDraft(input);
    if (stillCurrent && !stillCurrent()) return null;
    if (result.outcome === 'saved') {
      applyCanvasDocumentSaveSuccess({
        result,
        draftQueryCache: args.draftQueryCache,
        setDraftSession: args.setDraftSession,
        setDraftSaveStatus: args.setDraftSaveStatus,
        lastSavedSignatureRef: args.lastSavedSignatureRef,
      });
      args.restoreLayout(result.record.draft.nodePositions);
      return result.record.revision;
    }

    applyCanvasDocumentSaveConflict({
      result,
      draftQueryCache: args.draftQueryCache,
      setDraftSession: args.setDraftSession,
      setDraftSaveStatus: args.setDraftSaveStatus,
    });
  } catch (error) {
    if (!stillCurrent || stillCurrent())
      args.setDraftSaveStatus(statusAfterProjectFailure(args, error));
  }
  return null;
}

export function confirmedProjectRecord(
  args: CanvasProjectCanvasLifecycleCommandDto,
  revision: string
) {
  const data = args.graphDraftQuery.data;
  if (data?.accessMode !== 'writable' || !data.record) return null;
  if (resolveExpectedRevision(args) !== revision) return null;
  const signature = serializeCanvasDraftAuthoringSignature(args.currentDraftPayload);
  if (signature !== args.lastSavedSignatureRef.current) return null;
  return signature === serializeCanvasDraftAuthoringSignature(data.record.draft)
    ? data.record
    : null;
}
