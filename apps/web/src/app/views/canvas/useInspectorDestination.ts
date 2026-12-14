/** Merge a recovered destination into the editable inspector only, never into its authority. */
import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import {
  type DestinationJournal,
  readDestination,
  sameDestination,
} from './canvasDestinationJournal';
import type { DraftControllerState } from './CanvasInspectorDrafts';

export const InspectorDestinations = createContext<DestinationJournal | null>(null);

export function recoverInspectorDestination(
  initial: DraftControllerState,
  id: string,
  journal: DestinationJournal | null
) {
  const pending = journal?.snapshot().get(id);
  const { draft } = initial;
  if (!pending || draft.dvt?.kind !== 'transform') return initial;
  return { ...initial, draft: { ...draft, dvt: { ...draft.dvt, ...pending } } };
}

export function useRememberDestination(identity: string, id: string, state: DraftControllerState) {
  const journal = useContext(InspectorDestinations);
  const previous = useRef(state);
  useLayoutEffect(() => {
    const prior = previous.current;
    previous.current = state;
    if (!journal || state.nodeId !== identity) return;
    if (state.draft.dvt?.kind !== 'transform') return;
    const next = readDestination(state.draft.dvt);
    const current = readDestination(state.authoritativeDraft.dvt);
    if (!next) return;
    if (!sameDestination(next, current)) journal.write(id, next);
    else if (reverted(prior, state)) journal.confirm(id, readDestination(prior.draft.dvt)!);
  }, [journal, identity, id, state]);
}
function reverted(prior: DraftControllerState, current: DraftControllerState) {
  if (prior.authoritativeDraft !== current.authoritativeDraft) return false;
  const previous = readDestination(prior.draft.dvt);
  return previous != null && !sameDestination(previous, readDestination(current.draft.dvt));
}
