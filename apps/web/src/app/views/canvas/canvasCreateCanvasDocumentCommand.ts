/** Owned concern: persist first or explicitly replaced typed canvas documents through authoritative draft CAS save semantics. */
import { failedDraftStatus } from './canvasDraftSaveFailure';
import type { CanvasCreateCanvasDocumentCommandDto } from './canvasDraftLifecycle.types';
import {
  buildCreateCanvasDocumentDraftInput,
  resolveCreateCanvasDocumentCommandEligibility,
} from './canvasCreateCanvasDocumentCommandPolicy';
import {
  applyCanvasDocumentSaveConflict,
  applyCanvasDocumentSaveSuccess,
} from './canvasCreateCanvasDocumentSaveResult';

export async function executeCreateCanvasDocumentCommand({
  command,
  draftRepository,
  graphDraftQuery,
  draftQueryCache,
  canPersistGraphDraft,
  setDraftSession,
  setDraftSaveStatus,
  lastSavedSignatureRef,
  currentDraftPayload,
  invalidateInFlightSaveAttempt,
}: CanvasCreateCanvasDocumentCommandDto): Promise<boolean> {
  const eligibility = resolveCreateCanvasDocumentCommandEligibility({
    command,
    graphDraftQuery,
    canPersistGraphDraft,
  });
  if (eligibility.kind === 'blocked') {
    return false;
  }

  invalidateInFlightSaveAttempt();
  setDraftSaveStatus('saving');

  try {
    const result = await draftRepository.saveGraphDraft(
      buildCreateCanvasDocumentDraftInput({
        command,
        currentDraftPayload,
        expectedRevision: eligibility.expectedRevision,
      })
    );

    if (result.outcome === 'saved') {
      applyCanvasDocumentSaveSuccess({
        result,
        draftQueryCache,
        setDraftSession,
        setDraftSaveStatus,
        lastSavedSignatureRef,
      });
      return true;
    }

    applyCanvasDocumentSaveConflict({
      result,
      draftQueryCache,
      setDraftSession,
      setDraftSaveStatus,
    });
  } catch (error) {
    setDraftSaveStatus(failedDraftStatus(error));
  }
  return false;
}
