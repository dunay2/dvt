/** Own the independent worksheet lifetime for the selected protected workspace. */
import { useSyncExternalStore } from 'react';
import { useSessionContext } from '../services/AppServicesContext';
import { useAuthorizationStore } from '../stores/authorizationStore';
import { SqlWorksheet } from './sql/SqlWorksheet';
import { getSqlWorksheetScopeKey } from './sql/sqlWorksheet.types';

export default function SqlView(): JSX.Element {
  const session = useSessionContext();
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  const key = getSqlWorksheetScopeKey(scope);
  const principalId = useAuthorizationStore((state) => state.principalId);
  return <SqlWorksheet key={JSON.stringify([principalId, key])} scope={scope} scopeKey={key} />;
}
