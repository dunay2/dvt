/** Both SQL simplification and native plan inspection require this exact active catalog entry. */
import type { ConnectionRef, WorkspaceGraphDraftScope } from '@dvt/contracts';

import {
  WarehouseConnectionNotFoundError,
  type IWarehouseConnectionCatalog,
} from '../ports/warehouseSourceImport.js';

export type PostgresInspectionBinding = Readonly<{ credentialRef: string; database: string }>;

export async function resolvePostgresInspectionBinding(
  catalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>,
  scope: WorkspaceGraphDraftScope,
  connection: ConnectionRef
): Promise<PostgresInspectionBinding | undefined> {
  if (connection.provider !== 'postgres') return undefined;
  try {
    const entry = await catalog.getConnection(scope, connection.connectionId);
    if (entry.id !== connection.connectionId) return undefined;
    if (entry.type !== 'postgres' || !entry.credentialRef) return undefined;
    return { database: entry.database, credentialRef: entry.credentialRef };
  } catch (error) {
    if (error instanceof WarehouseConnectionNotFoundError) return undefined;
    throw error;
  }
}
