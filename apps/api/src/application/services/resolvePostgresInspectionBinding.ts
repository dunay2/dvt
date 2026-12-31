/** Both SQL simplification and native plan inspection require this exact active catalog entry. */
import type { ConnectionRef, WorkspaceGraphDraftScope } from '@dvt/contracts';

import { AUTHORIZATION_ACTION } from '../ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import {
  WarehouseConnectionNotFoundError,
  type IWarehouseConnectionCatalog,
} from '../ports/warehouseSourceImport.js';

import type { AuthorizeCommandScopeService } from './authorizeCommandScopeService.js';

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

export async function canReadPostgresInspection(
  authorizer: Pick<AuthorizeCommandScopeService, 'authorize'>,
  scope: WorkspaceGraphDraftScope,
  context: AuthorizedExecutionContext,
  action:
    | typeof AUTHORIZATION_ACTION.workspaceSourceImportView
    | typeof AUTHORIZATION_ACTION.workspaceSqlExecute = AUTHORIZATION_ACTION.workspaceSourceImportView
): Promise<boolean> {
  const permission = await authorizer.authorize(
    context.principal,
    { ...context.scope, action },
    context.requestId
  );
  if (!permission.ok) return false;
  const granted = permission.context.scope;
  if (granted.tenantId.value !== scope.tenantId) return false;
  if (granted.projectId?.value !== scope.projectId) return false;
  return granted.environmentId?.value === scope.environmentId;
}
