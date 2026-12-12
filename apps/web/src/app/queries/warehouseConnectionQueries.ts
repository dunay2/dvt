/** Own shared scoped connection metadata queries; commands and credentials stay behind their ports. */
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';

import type { SessionContextPort, WorkspaceScope } from '../ports/sessionContext';
import type { IWarehouseSourceImportPort, WarehouseConnection } from '../ports/workspace';
import { useSessionContext } from '../services/AppServicesContext';
import { useAuthorizationStore } from '../stores/authorizationStore';
import { principalQueryKey, queryKeys } from './queryKeys';

export type WarehouseConnectionCatalogScope = Readonly<
  Pick<WorkspaceScope, 'tenantId' | 'projectId' | 'environmentId'>
>;
type ConnectionListPort = Pick<IWarehouseSourceImportPort, 'listWarehouseConnections'>;

function sameScope(left: WarehouseConnectionCatalogScope, right: WarehouseConnectionCatalogScope) {
  return (
    left.tenantId === right.tenantId &&
    left.projectId === right.projectId &&
    left.environmentId === right.environmentId
  );
}

function connectionKey(scope: WarehouseConnectionCatalogScope, principalId: string | null) {
  return principalQueryKey(queryKeys.workspace.warehouseConnections(scope), principalId);
}

export function createWarehouseConnectionsQueryOptions(
  port: ConnectionListPort | undefined,
  session: SessionContextPort,
  scope: WarehouseConnectionCatalogScope,
  principalId: string | null = null
) {
  return {
    queryKey: connectionKey(scope, principalId),
    retry: false,
    queryFn: async (): Promise<readonly WarehouseConnection[]> => {
      // The existing port resolves its HTTP scope synchronously at invocation.
      if (!sameScope(scope, session.getWorkspaceScope()))
        throw new Error('Warehouse connection query scope changed.');
      if (port == null) throw new Error('Warehouse connection query port is unavailable.');
      return port.listWarehouseConnections();
    },
  };
}

export function useWarehouseConnectionsQuery(
  port: ConnectionListPort | undefined,
  options: Readonly<{ enabled?: boolean }> = {}
) {
  const session = useSessionContext();
  const principalId = useAuthorizationStore((state) => state.principalId);
  const scope = useSyncExternalStore(
    session.subscribeWorkspaceScope,
    session.getWorkspaceScopeSnapshot,
    session.getWorkspaceScopeSnapshot
  );
  return useQuery({
    ...createWarehouseConnectionsQueryOptions(port, session, scope, principalId),
    enabled: port != null && (options.enabled ?? true),
  });
}

export async function refreshConnectionIdentityProjections(
  queryClient: QueryClient
): Promise<void> {
  await Promise.allSettled([
    queryClient.invalidateQueries({ queryKey: queryKeys.workspace.graphDraftRoot() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.workspace.dbtProjectGraphRoot() }),
  ]);
}

/** Apply real command receipts to their captured scope, never the later ambient selection. */
export function useWarehouseConnectionCatalogCache() {
  const session = useSessionContext();
  const principalId = useAuthorizationStore((state) => state.principalId);
  const queryClient = useQueryClient();
  return useMemo(
    () => ({
      captureScope(): WarehouseConnectionCatalogScope {
        const { tenantId, projectId, environmentId } = session.getWorkspaceScope();
        return { tenantId, projectId, environmentId };
      },
      isCurrentScope(scope: WarehouseConnectionCatalogScope): boolean {
        return sameScope(scope, session.getWorkspaceScope());
      },
      refreshRenamedProjections: () => refreshConnectionIdentityProjections(queryClient),
      async acceptReceipt(
        scope: WarehouseConnectionCatalogScope,
        connection: WarehouseConnection
      ): Promise<void> {
        const queryKey = connectionKey(scope, principalId);
        await queryClient.cancelQueries({ queryKey, exact: true });
        queryClient.setQueryData<readonly WarehouseConnection[]>(queryKey, (current) =>
          current == null
            ? undefined
            : [...current.filter((item) => item.id !== connection.id), connection].sort(
                (left, right) => left.name.localeCompare(right.name)
              )
        );
        await queryClient.invalidateQueries({ queryKey, exact: true });
      },
    }),
    [session, queryClient, principalId]
  );
}
