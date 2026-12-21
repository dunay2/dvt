import type { WorkspaceFailureReason } from '../../ports/workspaceFailure';
import { workspaceFailureReason } from '../../services/workspace/workspaceFailure';
import type { Dispatch, SetStateAction } from 'react';
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';

import type { CanvasDraftQueryCache } from './canvasDraftQueryCache';
import type { CanvasDraftRepository, CanvasDraftSaveResult } from './canvasDraftRepository';
import type { CanvasDraftSession } from './canvasDraftSession';
import type {
  DraftAttemptRefs,
  DraftSaveCompletion,
  DraftSaveStatus,
} from './canvasDraftLifecycle.types';
import {
  applyConflictResolution,
  applySavedDraftResolution,
  type DraftSaveAttempt,
  isStaleSaveResolution,
  markDraftSaving,
  restoreEditingAfterSaveFailure,
  startNextSaveAttempt,
} from './canvasDraftPersistenceRuntime';

type SetDraftSession = Dispatch<SetStateAction<CanvasDraftSession>>;
type SetDraftSaveStatus = Dispatch<SetStateAction<DraftSaveStatus>>;

type SaveResolutionContext = PerformCanvasDraftSaveArgs & { saveAttempt: DraftSaveAttempt };

export type PerformCanvasDraftSaveArgs = {
  refs: DraftAttemptRefs;
  draftRepository: CanvasDraftRepository;
  currentDraftPayload: WorkspaceGraphAuthoringDraft;
  draftSession: CanvasDraftSession;
  createDraftIdempotencyKey: () => string;
  setDraftSession: SetDraftSession;
  setDraftSaveStatus: SetDraftSaveStatus;
  draftQueryCache: CanvasDraftQueryCache;
  currentDraftPayloadSignature: string;
  refreshWorkspaceFilesAfterSave: boolean;
};

function resolveDraftSaveSuccess(
  result: CanvasDraftSaveResult,
  {
    refs,
    saveAttempt,
    draftQueryCache,
    setDraftSession,
    setDraftSaveStatus,
    currentDraftPayloadSignature,
    refreshWorkspaceFilesAfterSave,
  }: SaveResolutionContext
) {
  if (isStaleSaveResolution(refs, saveAttempt)) {
    return;
  }

  refs.confirmedSaveReceiptRef.current = {
    generation: saveAttempt.generation,
    signature: currentDraftPayloadSignature,
    result,
  };
  if (result.outcome === 'conflict') {
    applyConflictResolution({
      draftQueryCache,
      setDraftSession,
      setDraftSaveStatus: (status) => setDraftSaveStatus(status),
      refs,
      currentState: result.remoteDraftState,
    });
    refs.activeSaveAttemptRef.current = null;
    return;
  }

  applySavedDraftResolution({
    draftQueryCache,
    currentDraftPayloadSignature,
    refs,
    setDraftSession,
    setDraftSaveStatus: (status) => setDraftSaveStatus(status),
    remoteDraftState: result.remoteDraftState,
  });
  refs.activeSaveAttemptRef.current = null;
  if (refreshWorkspaceFilesAfterSave) {
    void draftQueryCache.refreshWorkspaceFilesAfterSourceRemoval().catch(() => undefined);
  }
}

function resolveDraftSaveFailure(
  reason: WorkspaceFailureReason | undefined,
  {
    refs,
    saveAttempt,
    setDraftSession,
    setDraftSaveStatus,
    currentDraftPayloadSignature,
  }: SaveResolutionContext
) {
  if (isStaleSaveResolution(refs, saveAttempt)) {
    return;
  }

  refs.activeSaveAttemptRef.current = null;
  refs.confirmedSaveReceiptRef.current = null;
  restoreEditingAfterSaveFailure(refs, currentDraftPayloadSignature, setDraftSession, (fallback) =>
    setDraftSaveStatus(reason ?? fallback)
  );
}

async function writeDraft(
  context: SaveResolutionContext,
  expectedRevision: string | null
): Promise<void> {
  const { draftRepository, currentDraftPayload, createDraftIdempotencyKey, saveAttempt } = context;
  let result: CanvasDraftSaveResult;
  try {
    result = await draftRepository.saveGraphDraft({
      draft: currentDraftPayload,
      expectedRevision,
      idempotencyKey: createDraftIdempotencyKey(),
    });
  } catch (error) {
    const reason = workspaceFailureReason(error);
    resolveDraftSaveFailure(reason, context);
    saveAttempt.settle(reason ? { outcome: 'failed', reason } : { outcome: 'failed' });
    return;
  }
  try {
    resolveDraftSaveSuccess(result, context);
  } finally {
    saveAttempt.settle(result);
  }
}

type SaveDecision =
  | { action: 'reuse'; result: CanvasDraftSaveResult }
  | { action: 'write'; session: CanvasDraftSession };

function decideNextSave({
  refs,
  draftSession,
  currentDraftPayloadSignature,
}: PerformCanvasDraftSaveArgs): SaveDecision {
  const receipt = refs.confirmedSaveReceiptRef.current;
  if (receipt?.generation !== refs.saveAttemptGenerationRef.current) {
    return { action: 'write', session: draftSession };
  }
  if (receipt.result.outcome === 'conflict' || receipt.signature === currentDraftPayloadSignature) {
    return { action: 'reuse', result: receipt.result };
  }
  return {
    action: 'write',
    session: {
      ...draftSession,
      syncState: 'editing',
      draftRevision: receipt.result.record.revision,
    },
  };
}

export function performCanvasDraftSave(
  args: PerformCanvasDraftSaveArgs
): Promise<DraftSaveCompletion> {
  const { refs, currentDraftPayloadSignature, setDraftSaveStatus, setDraftSession } = args;
  const activeSaveAttempt = refs.activeSaveAttemptRef.current;
  if (activeSaveAttempt != null) return activeSaveAttempt.completion;

  const decision = decideNextSave(args);
  if (decision.action === 'reuse') {
    setDraftSaveStatus(decision.result.outcome === 'saved' ? 'saved' : 'idle');
    return Promise.resolve(decision.result);
  }
  const saveAttempt = startNextSaveAttempt(refs, currentDraftPayloadSignature);
  markDraftSaving(setDraftSession, decision.session);
  setDraftSaveStatus('saving');
  void writeDraft({ ...args, saveAttempt }, decision.session.draftRevision);
  return saveAttempt.completion;
}
