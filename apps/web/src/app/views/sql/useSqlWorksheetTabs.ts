/** The worksheet owns tab membership even when the editor route is still loading. */
import { createContext, useContext, useLayoutEffect, useReducer } from 'react';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { configureSqlWorksheetLayout } from './sqlWorksheetLayout';
import { readWorksheetLayout, retainWorksheetLayout } from './sqlWorksheetDraftStore';

const revokeHistory = { type: 'revokeHistory' } as const;

export function useSqlWorksheetTabs(scopeKey: string) {
  const principalId = useAuthorizationStore((state) => state.principalId);
  const canView = useAuthorizationStore((state) => state.userPermissions.canViewSqlHistory);
  const canViewHistory = principalId != null && canView === true;
  const [retained, dispatch] = useReducer(
    configureSqlWorksheetLayout,
    scopeKey,
    readWorksheetLayout
  );
  const layout = canViewHistory ? retained : configureSqlWorksheetLayout(retained, revokeHistory);

  useLayoutEffect(() => {
    if (!canViewHistory) dispatch(revokeHistory);
    retainWorksheetLayout(scopeKey, principalId, layout);
  }, [canViewHistory, scopeKey, principalId, layout]);

  function openExecution(executionId: string): void {
    if (canViewHistory) dispatch({ type: 'recover', executionId });
  }

  return { layout, dispatch, openExecution };
}

export type WorksheetTabs = ReturnType<typeof useSqlWorksheetTabs>;
export const WorksheetTabsContext = createContext<WorksheetTabs | null>(null);

export function useWorksheetDocuments() {
  const tabs = useContext(WorksheetTabsContext);
  if (!tabs) throw new Error('The SQL worksheet requires a workbench tab owner.');
  return tabs;
}
