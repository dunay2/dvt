/**
 * Owned concern: bind the local Canvas draft aggregate to one workspace identity at a time.
 * @baseline GH-3572: an interrupted render can predate the latest command snapshot.
 * @decision Commands and renders read the same workspace-local snapshot, even during a cache notification.
 * @consequence Older renders cannot discard pending save markers or local edits.
 * @version 1.1.0
 */
import { useState, type Dispatch, type SetStateAction } from 'react';

import { createStore, useStore } from 'zustand';
import { canvasDraftSession, type CanvasDraftSession } from './canvasDraftSession';

type ScopedDraftSession = {
  workspaceLayoutKey: string;
  store: ReturnType<typeof createDraftStore>;
};

export type CanvasDraftSessionCommandRunner = <
  TResult extends
    | Readonly<{ outcome: 'applied'; draftSession: CanvasDraftSession }>
    | Readonly<{ outcome: 'rejected' }>
    | Readonly<{ outcome: 'no_changes' }>,
>(
  command: (currentSession: CanvasDraftSession) => TResult
) => TResult;

function createDraftStore() {
  const store = createStore<CanvasDraftSession>(() =>
    canvasDraftSession.machine.createBootstrapping()
  );
  const setSession: Dispatch<SetStateAction<CanvasDraftSession>> = (update) => {
    store.setState(update, true);
  };
  const runCommand: CanvasDraftSessionCommandRunner = (command) => {
    const result = command(store.getState());
    if (result.outcome === 'applied') setSession(result.draftSession);
    return result;
  };
  return { ...store, setSession, runCommand };
}

export function useCanvasWorkspaceDraftSession(
  workspaceLayoutKey: string
): readonly [
  CanvasDraftSession,
  Dispatch<SetStateAction<CanvasDraftSession>>,
  CanvasDraftSessionCommandRunner,
] {
  const [scope, setScope] = useState<ScopedDraftSession>(() => ({
    workspaceLayoutKey,
    store: createDraftStore(),
  }));
  const store = scope.workspaceLayoutKey === workspaceLayoutKey ? scope.store : createDraftStore();
  if (store !== scope.store) setScope({ workspaceLayoutKey, store });
  return [useStore(store), store.setSession, store.runCommand] as const;
}
