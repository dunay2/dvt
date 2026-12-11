import { useWarehouseConnectionsQuery } from '../../queries/warehouseConnectionQueries';
import {
  useSqlWorksheetPort,
  useWarehouseSourceImportPort,
} from '../../services/AppServicesContext';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import type { SqlWorksheetConnection } from './sqlWorksheet.types';
import { resolveSqlWorksheetCopy } from './sqlWorksheetCopy';
import { useSqlWorksheet } from './useSqlWorksheet';
import { getSqlWorksheetDraft, type SqlDraftSurface } from './sqlWorksheetDraftStore';
import { useSqlWorksheetDraft } from './useSqlWorksheetDraft';

const NO_CONNECTIONS: readonly SqlWorksheetConnection[] = [];

export function useWorkspaceSqlWorksheet(
  scopeKey: string,
  {
    readsHistory,
    readsConnections = true,
    surface = 'worksheet',
  }: Readonly<{
    readsHistory: boolean;
    readsConnections?: boolean;
    surface?: SqlDraftSurface;
  }>
) {
  const locale = useApplicationLanguageStore((state) => state.language);
  const principalId = useAuthorizationStore((state) => state.principalId);
  const { canExecuteSql, canViewSqlHistory } = useAuthorizationStore(
    (state) => state.userPermissions
  );
  const port = useSqlWorksheetPort();
  const warehouse = useWarehouseSourceImportPort();
  const connections = useWarehouseConnectionsQuery(warehouse, { enabled: readsConnections });
  const initialDraft = getSqlWorksheetDraft({ scopeKey, surface })?.fields;
  const worksheet = useSqlWorksheet({
    scopeKey,
    port,
    canExecute: canExecuteSql === true,
    canViewHistory: canViewSqlHistory === true,
    readsHistory,
    connections: connections.data ?? NO_CONNECTIONS,
    ...(initialDraft ? { initialDraft } : {}),
  });
  const savedAt = useSqlWorksheetDraft(scopeKey, surface, principalId, worksheet.state);
  return {
    worksheet,
    connections: connections.data ?? NO_CONNECTIONS,
    connectionError: connections.isError,
    hasConnectionSnapshot: connections.isSuccess,
    retryConnections: () => void connections.refetch(),
    copy: resolveSqlWorksheetCopy(locale),
    locale,
    principalId,
    savedAt,
  };
}
