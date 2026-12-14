/** Align an already mounted Canvas with a newly observed protected graph revision. */
import { useEffect, useRef } from 'react';
import { canvasDraftSession } from './canvasDraftSession';
import type { UseCanvasDraftPersistenceArgs } from './useCanvasDraftPersistence';
import { buildCanonicalSnapshotFromDraftState } from './useCanvasDraftRecoveryActions';
import { clearSaveDebounce } from './canvasDraftPersistenceRuntime';

type RevisionSync = Pick<
  UseCanvasDraftPersistenceArgs,
  | 'draftSession'
  | 'graphDraftQuery'
  | 'graphAuthorityQuery'
  | 'refs'
  | 'invalidateInFlightSaveAttempt'
  | 'applyReloadedRemoteDraft'
>;

function readyToSync(query: { isPending: boolean; isError: boolean }) {
  return !query.isPending && !query.isError;
}

function canAdopt(session: RevisionSync['draftSession'], revision: string | null) {
  return (
    revision !== null &&
    session.draftRevision !== revision &&
    session.syncState === 'editing' &&
    !canvasDraftSession.machine.hasDirtyLocalAuthoring(session)
  );
}

export function useCanvasRemoteRevision({
  draftSession,
  graphDraftQuery,
  graphAuthorityQuery,
  refs,
  invalidateInFlightSaveAttempt,
  applyReloadedRemoteDraft,
}: RevisionSync) {
  const remote = graphDraftQuery.data;
  const revision = remote?.record?.revision ?? null;
  const previous = useRef(revision);
  const ready = readyToSync(graphDraftQuery) && readyToSync(graphAuthorityQuery);
  const changed = ready && previous.current !== revision && canAdopt(draftSession, revision);
  useEffect(() => {
    if (!ready) return;
    previous.current = revision;
    const record = remote?.record;
    if (!changed || !record) return;
    clearSaveDebounce(refs);
    invalidateInFlightSaveAttempt();
    applyReloadedRemoteDraft(remote, buildCanonicalSnapshotFromDraftState(remote));
  }, [
    changed,
    ready,
    revision,
    remote,
    draftSession,
    refs,
    invalidateInFlightSaveAttempt,
    applyReloadedRemoteDraft,
  ]);
  // A local projection must still go through the existing compare-and-swap save.
  return changed;
}
