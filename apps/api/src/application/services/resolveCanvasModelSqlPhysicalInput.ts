/** Complete physical type facts through the bounded, authorized catalog query. */
import type { ConnectedSourceRef, WorkspaceGraphAuthoringNode } from '@dvt/contracts';
import { WorkspaceGraphDraftScopeSchema } from '@dvt/contracts';

import { AUTHORIZATION_ACTION } from '../ports/accessDecision.js';
import type { AuthorizedExecutionContext } from '../ports/authContract.js';
import {
  CanvasModelSqlAccessDeniedError,
  CanvasModelSqlUnavailableError,
} from '../ports/canvasModelSql.js';
import {
  WarehouseSourceDiscoveryFailedError,
  WarehouseConnectionNotFoundError,
} from '../ports/warehouseSourceImport.js';

import type { AuthorizeCommandScopeService } from './authorizeCommandScopeService.js';
import {
  completeSqlCatalogColumns,
  needsDecimalDescriptor,
  sqlCatalogLookup,
  typedSqlCatalogColumns,
} from './canvasModelSqlCatalogColumns.js';
import {
  physicalModelSqlPublication,
  physicalModelSqlSourceRef,
} from './canvasModelSqlPublications.js';
import type { ListWarehouseConnectionSourceObjectsUseCase } from './listWarehouseConnectionSourceObjectsUseCase.js';

type CatalogReader = Pick<ListWarehouseConnectionSourceObjectsUseCase, 'execute'>;

function scopeIdentity(scope: AuthorizedExecutionContext['scope']) {
  return [scope.tenantId.value, scope.projectId?.value, scope.environmentId?.value];
}

export class ResolveCanvasModelSqlPhysicalInput {
  public constructor(
    private readonly deps: Readonly<{
      catalog: CatalogReader;
      authorizer: Pick<AuthorizeCommandScopeService, 'authorize'>;
    }>
  ) {}

  public async execute(node: WorkspaceGraphAuthoringNode, context: AuthorizedExecutionContext) {
    const savedColumns = typedSqlCatalogColumns.safeParse(node.metadata?.['columns']).data;
    if (savedColumns?.every(({ type }) => !needsDecimalDescriptor(type)))
      return physicalModelSqlPublication(node);
    const ref = physicalModelSqlSourceRef(node);
    const lookup = sqlCatalogLookup.safeParse(node.metadata);
    if (!lookup.success) throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');

    const scope = await this.authorizeCatalogScope(context);
    const page = await this.readCatalog(node, scope, ref, lookup.data.tableName);
    const columns = completeSqlCatalogColumns(node, {
      page,
      sourceObjectId: ref.sourceObjectId,
      lookup: lookup.data,
      savedColumns,
    });
    return physicalModelSqlPublication({ ...node, metadata: { ...node.metadata, columns } });
  }

  private async authorizeCatalogScope(context: AuthorizedExecutionContext) {
    const permission = await this.deps.authorizer.authorize(
      context.principal,
      { ...context.scope, action: AUTHORIZATION_ACTION.workspaceSourceImportView },
      context.requestId
    );
    if (!permission.ok) throw new CanvasModelSqlAccessDeniedError();
    const approved = scopeIdentity(permission.context.scope);
    const requested = scopeIdentity(context.scope);
    if (!requested.every((part, index) => part === approved[index]))
      throw new CanvasModelSqlAccessDeniedError();
    const [tenantId, projectId, environmentId] = requested;
    const scope = WorkspaceGraphDraftScopeSchema.safeParse({ tenantId, projectId, environmentId });
    if (!scope.success) throw new CanvasModelSqlUnavailableError('input_unavailable');
    return scope.data;
  }

  private async readCatalog(
    node: WorkspaceGraphAuthoringNode,
    scope: Parameters<CatalogReader['execute']>[0],
    ref: ConnectedSourceRef,
    table: string
  ) {
    try {
      return await this.deps.catalog.execute(scope, ref.connectionRef.connectionId, {
        kind: 'name-search',
        name: table,
        limit: 100,
      });
    } catch (error) {
      if (error instanceof WarehouseConnectionNotFoundError)
        throw CanvasModelSqlUnavailableError.forInput(node, 'source_connection');
      if (error instanceof WarehouseSourceDiscoveryFailedError)
        throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');
      throw error;
    }
  }
}
