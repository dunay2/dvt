import type { Dispatch, SetStateAction } from 'react';
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';

import type { CanvasDraftQueryCache } from './canvasDraftQueryCache';
import type { CanvasDraftRepository } from './canvasDraftRepository';
import type { CanvasAuthoringDraftReadModel } from './canvasDraftReadModel';
import type { CanvasDraftSession } from './canvasDraftSession';
import type {
  DraftAttemptRefs,
  DraftSaveStatus,
  GraphAuthorityQueryState,
  GraphDraftQueryState,
} from './canvasDraftLifecycle.types';
import type { CanvasDraftLifecycleCanonicalSnapshot } from './canvasDraftLifecycleSnapshot';
import { useCanvasRemoteRevision } from './useCanvasRemoteRevision';
import { useCanvasDraftAutosave } from './useCanvasDraftAutosave';
import { useCanvasDraftRecoveryActions } from './useCanvasDraftRecoveryActions';

export type UseCanvasDraftPersistenceArgs = {
  draftRepository: CanvasDraftRepository;
  graphDraftQuery: GraphDraftQueryState;
  graphAuthorityQuery: GraphAuthorityQueryState;
  draftQueryCache: CanvasDraftQueryCache;
  draftSession: CanvasDraftSession;
  setDraftSession: Dispatch<SetStateAction<CanvasDraftSession>>;
  currentDraftPayloadSignature: string;
  currentDraftPayload: WorkspaceGraphAuthoringDraft;
  canPersistGraphDraft: boolean;
  canPersistCurrentDraft: boolean;
  refs: DraftAttemptRefs;
  setDraftSaveStatus: Dispatch<SetStateAction<DraftSaveStatus>>;
  invalidateInFlightSaveAttempt: () => void;
  applyReloadedRemoteDraft: (
    remoteDraftState: CanvasAuthoringDraftReadModel,
    reloadedCanonicalSnapshot: CanvasDraftLifecycleCanonicalSnapshot
  ) => void;
  createDraftIdempotencyKey: () => string;
};

export function useCanvasDraftPersistence({
  draftRepository,
  graphDraftQuery,
  graphAuthorityQuery,
  draftQueryCache,
  draftSession,
  setDraftSession,
  currentDraftPayloadSignature,
  currentDraftPayload,
  canPersistGraphDraft,
  canPersistCurrentDraft,
  refs,
  setDraftSaveStatus,
  invalidateInFlightSaveAttempt,
  applyReloadedRemoteDraft,
  createDraftIdempotencyKey,
}: UseCanvasDraftPersistenceArgs) {
  const reconciling = useCanvasRemoteRevision({
    draftSession,
    graphDraftQuery,
    graphAuthorityQuery,
    refs,
    invalidateInFlightSaveAttempt,
    applyReloadedRemoteDraft,
  });
  useCanvasDraftAutosave({
    draftRepository,
    graphDraftQuery,
    graphAuthorityQuery,
    draftQueryCache,
    draftSession,
    setDraftSession,
    currentDraftPayloadSignature,
    currentDraftPayload,
    canPersistGraphDraft: canPersistGraphDraft && !reconciling,
    canPersistCurrentDraft,
    refs,
    setDraftSaveStatus,
    createDraftIdempotencyKey,
  });

  const { reloadLatestDraft } = useCanvasDraftRecoveryActions({
    draftQueryCache,
    refs,
    setDraftSaveStatus,
    invalidateInFlightSaveAttempt,
    applyReloadedRemoteDraft,
  });

  return {
    reloadLatestDraft,
  };
}
