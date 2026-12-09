/** Complete physical type facts through the bounded, authorized catalog query. */
import type {
  ConnectedSourceRef,
  SourceObjectCatalogResponse,
  WorkspaceGraphAuthoringNode,
} from '@dvt/contracts';
import { WorkspaceGraphDraftScopeSchema } from '@dvt/contracts';
import { normalizeProjectionDataType } from '@dvt/postgres-projection';
import { z } from 'zod';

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
  physicalModelSqlPublication,
  physicalModelSqlSourceRef,
} from './canvasModelSqlPublications.js';
import type { ListWarehouseConnectionSourceObjectsUseCase } from './listWarehouseConnectionSourceObjectsUseCase.js';

const typedColumn = z.object({ name: z.string(), type: z.string(), nullable: z.boolean() });
const typedColumns = z.array(typedColumn);
const catalogLookup = z.object({
  schema: z.string(),
  tableName: z.string(),
  columns: z.array(z.object({ name: z.string() })),
});
type CatalogLookup = z.infer<typeof catalogLookup>;
type CatalogReader = Pick<ListWarehouseConnectionSourceObjectsUseCase, 'execute'>;
type PhysicalColumn = z.infer<typeof typedColumn>;

function needsDecimalDescriptor(type: string): boolean {
  return ['numeric', 'decimal'].includes(normalizeProjectionDataType(type));
}

function completeDecimalColumn(
  node: WorkspaceGraphAuthoringNode,
  saved: PhysicalColumn,
  observed: PhysicalColumn
): PhysicalColumn {
  if (observed.nullable !== saved.nullable)
    throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');
  const [base] = observed.type.split('(', 1);
  if (!needsDecimalDescriptor(base ?? ''))
    throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');
  return observed;
}

function scopeIdentity(scope: AuthorizedExecutionContext['scope']) {
  return [scope.tenantId.value, scope.projectId?.value, scope.environmentId?.value];
}

function matchCatalogSource(
  page: SourceObjectCatalogResponse,
  sourceObjectId: string,
  lookup: CatalogLookup
) {
  if (page.kind !== 'object-page') return undefined;
  return page.objects.find(({ objectId, locator }) => {
    if (objectId !== sourceObjectId || locator.kind !== 'relation') return false;
    return locator.schema === lookup.schema && locator.name === lookup.tableName;
  });
}

function resolveCatalogColumns(
  node: WorkspaceGraphAuthoringNode,
  source: ReturnType<typeof matchCatalogSource>,
  lookup: CatalogLookup,
  savedColumns?: readonly PhysicalColumn[]
) {
  const columns = source?.columns ?? [];
  return lookup.columns.map(({ name }, ordinal) => {
    const saved = savedColumns?.[ordinal];
    if (saved && !needsDecimalDescriptor(saved.type)) return saved;
    const column = columns.find((candidate) => candidate.name === name);
    if (column == null) throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');
    return saved ? completeDecimalColumn(node, saved, column) : column;
  });
}

export class ResolveCanvasModelSqlPhysicalInput {
  public constructor(
    private readonly deps: Readonly<{
      catalog: CatalogReader;
      authorizer: Pick<AuthorizeCommandScopeService, 'authorize'>;
    }>
  ) {}

  public async execute(node: WorkspaceGraphAuthoringNode, context: AuthorizedExecutionContext) {
    const savedColumns = typedColumns.safeParse(node.metadata?.['columns']).data;
    if (savedColumns?.every(({ type }) => !needsDecimalDescriptor(type)))
      return physicalModelSqlPublication(node);
    const ref = physicalModelSqlSourceRef(node);
    const lookup = catalogLookup.safeParse(node.metadata);
    if (!lookup.success) throw CanvasModelSqlUnavailableError.forInput(node, 'source_columns');

    const scope = await this.authorizeCatalogScope(context);
    const page = await this.readCatalog(node, scope, ref, lookup.data.tableName);
    const source = matchCatalogSource(page, ref.sourceObjectId, lookup.data);
    const columns = resolveCatalogColumns(node, source, lookup.data, savedColumns);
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
