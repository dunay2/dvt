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

const NO_CONNECTIONS: readonly SqlWorksheetConnection[] = [];

export function useWorkspaceSqlWorksheet(
  scopeKey: string,
  {
    readsHistory,
    readsConnections = true,
  }: Readonly<{
    readsHistory: boolean;
    readsConnections?: boolean;
  }>
) {
  const locale = useApplicationLanguageStore((state) => state.language);
  const { canExecuteSql, canViewSqlHistory } = useAuthorizationStore(
    (state) => state.userPermissions
  );
  const port = useSqlWorksheetPort();
  const warehouse = useWarehouseSourceImportPort();
  const connections = useWarehouseConnectionsQuery(warehouse, { enabled: readsConnections });
  const worksheet = useSqlWorksheet({
    scopeKey,
    port,
    canExecute: canExecuteSql === true,
    canViewHistory: canViewSqlHistory === true,
    readsHistory,
    connections: connections.data ?? NO_CONNECTIONS,
  });
  return {
    worksheet,
    connections: connections.data ?? NO_CONNECTIONS,
    connectionError: connections.isError,
    retryConnections: () => void connections.refetch(),
    copy: resolveSqlWorksheetCopy(locale),
    locale,
  };
}
