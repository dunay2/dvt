/** Keep the graph key and its admission bound to the same reader and granted workspace. */
import { useCallback, useSyncExternalStore } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { shallow } from 'zustand/shallow';
import { WorkspaceRejection } from '../ports/workspaceFailure';
import type { SessionContextPort, WorkspaceScope } from '../ports/sessionContext';
import { useSessionContext, useWorkspaceScopeSelection } from '../services/AppServicesContext';
import { SessionContextDiscardedError } from '../services/session/sessionContextPublication';
import { WorkspaceScopeSelectionError } from '../services/session/workspaceScopeSelectionPort';
import { useAuthorizationStore } from '../stores/authorizationStore';
import type { DbtGraphReader } from './queryKeys';

function grantedScope(session: SessionContextPort): WorkspaceScope | undefined {
  try {
    return session.getWorkspaceScopeSnapshot();
  } catch (error) {
    if (error instanceof WorkspaceScopeSelectionError) return undefined;
    throw error;
  }
}

function readerIdentity({
  principalType,
  principalId,
  userPermissions,
}: ReturnType<typeof useAuthorizationStore.getState>): DbtGraphReader {
  return { principalType, principalId, canBrowseFiles: userPermissions.canBrowseFiles === true };
}

function useGrantedScope(session: SessionContextPort): WorkspaceScope | undefined {
  const selection = useWorkspaceScopeSelection();
  // Revoking a grant can leave the selected IDs unchanged.
  const subscribe = useCallback(
    (changed: () => void) => {
      const stopScope = session.subscribeWorkspaceScope(changed);
      const stopGrants = selection.subscribeSelection(changed);
      return () => {
        stopScope();
        stopGrants();
      };
    },
    [session, selection]
  );
  const read = () => grantedScope(session);
  return useSyncExternalStore(subscribe, read, read);
}

export function useDbtGraphAccess() {
  const session = useSessionContext();
  const scope = useGrantedScope(session);
  const reader = useAuthorizationStore(useShallow(readerIdentity));
  const assertCurrent = (signal: AbortSignal): void => {
    signal.throwIfAborted();
    if (
      grantedScope(session) !== scope ||
      !shallow(readerIdentity(useAuthorizationStore.getState()), reader)
    ) {
      throw new SessionContextDiscardedError('superseded');
    }
    if (!reader.principalId || !reader.canBrowseFiles) {
      throw new WorkspaceRejection(
        reader.principalId ? 'forbidden' : 'unauthorized',
        'Project file access is required.'
      );
    }
  };
  return { scope, reader, assertCurrent };
}
