/** Derive document lifetime and layout keys from the admitted session. */
import { useSyncExternalStore } from 'react';
import { useSessionContext } from '../../services/AppServicesContext';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { getSqlWorksheetScopeKey } from '../../views/sql/sqlWorksheet.types';
import { workbenchLayoutKey } from './workbenchLayout';

export function useWorkbenchScope() {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  const principalId = useAuthorizationStore((state) => state.principalId);
  const userPermissions = useAuthorizationStore((state) => state.userPermissions);
  const identity = [
    principalId,
    scope.tenantId,
    scope.projectId,
    scope.environmentId,
    scope.targetAdapter,
  ];
  const storageKey = userPermissions.canExecuteSql ? workbenchLayoutKey(identity) : null;
  const instanceKey = JSON.stringify([
    ...identity,
    userPermissions.canExecuteSql,
    userPermissions.canViewSqlHistory,
    userPermissions.canBrowseFiles,
    userPermissions.canPersistGraphDraft,
    userPermissions.canListRuns,
    userPermissions.canRun,
  ]);
  return { instanceKey, storageKey, scopeKey: getSqlWorksheetScopeKey(scope) };
}
