/** Capture one workspace at admission. A recheck may reject the request but never retarget it. */
import type { WorkspaceScope } from '../../ports/sessionContext';
import { SessionContextDiscardedError } from '../session/sessionContextPublication';
import {
  readGrantedWorkspaceScope,
  sameWorkspaceScopeIdentity,
  WorkspaceScopeSelectionError,
} from '../session/workspaceScopeSelectionPort';

export type ApiRequestContext = Readonly<{
  scope: Readonly<WorkspaceScope> | undefined;
  signal: AbortSignal | null | undefined;
  assertCurrent: () => void;
}>;

function requireCurrentWorkspace(scope: Readonly<WorkspaceScope>): void {
  try {
    const current = readGrantedWorkspaceScope();
    if (sameWorkspaceScopeIdentity(scope, current) && scope.targetAdapter === current.targetAdapter)
      return;
  } catch (error) {
    if (!(error instanceof WorkspaceScopeSelectionError)) throw error;
  }
  throw new SessionContextDiscardedError('superseded');
}

export function captureApiRequestContext({
  includeSessionHeaders = true,
  workspaceScope,
  signal,
}: Readonly<{
  includeSessionHeaders?: boolean;
  workspaceScope?: Readonly<WorkspaceScope>;
  signal?: AbortSignal | null;
}>): ApiRequestContext {
  const expected = workspaceScope ? { ...workspaceScope } : undefined;
  const assertCurrent = (): void => {
    signal?.throwIfAborted();
    if (expected) requireCurrentWorkspace(expected);
  };
  assertCurrent();
  const scope = includeSessionHeaders ? (expected ?? readGrantedWorkspaceScope()) : undefined;
  return { scope, signal, assertCurrent };
}
