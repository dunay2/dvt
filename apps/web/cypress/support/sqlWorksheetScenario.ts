/** Controlled SQL worksheet warehouse, publication and execution receipts for browser proofs. */
import {
  ConnectedSourceRefSchema,
  DvtTransformAuthoringAuthorityV1Schema,
  ExecuteWorkspaceSqlRequestSchema,
  SourceObjectSchema,
  TransformSqlProjectionResponseSchema,
  WorkspaceSqlExecutionSchema,
  buildRelationalSourceObjectId,
  type ExecuteWorkspaceSqlRequest,
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceSqlExecution,
  type WorkspaceSqlFailure,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

import type { WarehouseConnection } from '../../src/app/ports/workspace';

import { stubStatefulCanvasDraftAuthoring } from './canvasDraftAuthoring';
import { stubE2eApi, stubE2eJsonApi } from './e2eApiStub';
import { E2E_PROJECT_WORKSPACE, stubShellBootstrapApis } from './workspaceSession';

export const executionPath = '/workspace/sql/executions';
export const bareRelation = '"raw"."orders"';
export const objectPath = '/workspace/warehouse/connections/warehouse-a/objects';
export const executionId = `1795478400000-${'a'.repeat(32)}-00000000-0000-4000-8000-000000000001`;
export const earlierExecutionId = `1795392000000-${'a'.repeat(32)}-00000000-0000-4000-8000-000000000002`;
export const locator = {
  kind: 'relation',
  catalog: 'dvt',
  schema: 'raw',
  name: 'orders',
  relationType: 'table',
} as const;
export const connection = {
  id: 'warehouse-a',
  name: 'SQL proof warehouse',
  type: 'postgres',
  database: 'dvt',
} as const;

export function editWarehouseConnection(): string {
  const name = 'Renamed SQL proof warehouse';
  cy.get('[data-slot="sql-worksheet-toolbar"] button[aria-label="Connections"]').click();
  cy.get('[role="dialog"]').within(() => {
    cy.contains('button', connection.name).click();
    cy.contains('button', 'Test connection').click();
    cy.contains('Connection passed').should('be.visible');
    cy.contains('button', 'Rename connection').click();
    cy.get('[data-slot="source-import-rename-connection-name"]').clear().type(name);
    cy.contains('button', 'Save name').click();
    cy.contains('Connection name updated').should('be.visible');
    cy.contains('button', /^Done$/).click();
  });
  return name;
}

function prepareConnectionCatalog(connections: readonly WarehouseConnection[]): void {
  const catalogPath = '/workspace/warehouse/connections';
  const connectionPath = `${catalogPath}/${connection.id}`;
  let catalog = connections;
  stubE2eApi('GET', catalogPath, () => ({ body: catalog }));
  stubE2eApi('POST', catalogPath, ({ body }) => {
    expect(body).to.deep.include({ name: connection.name, database: connection.database });
    catalog = [connection, ...catalog];
    return { statusCode: 201, body: connection };
  });
  stubE2eApi('PATCH', connectionPath, ({ body }) => {
    const updated = { ...connection, name: (body as { name: string }).name };
    catalog = catalog.map((item) => (item.id === connection.id ? updated : item));
    return { body: updated };
  });
  stubE2eJsonApi('POST', `${connectionPath}/test`, {
    connectionId: connection.id,
    status: 'passed',
    checkedAt: '2026-11-25T00:00:00.000Z',
    objectCount: 1,
  });
}

function prepareWarehouse(connections: readonly WarehouseConnection[] = [connection]): void {
  prepareConnectionCatalog(connections);
  const object = SourceObjectSchema.parse({
    objectId: buildRelationalSourceObjectId(locator),
    displayName: 'Orders',
    locator,
    columns: [
      { name: 'order_id', type: 'integer', nullable: false },
      { name: 'total', type: 'numeric', nullable: false },
    ],
    metricEvidence: {
      observedAt: '2026-11-25T00:00:00.000Z',
      observationScope: { kind: 'snapshot' },
      rowCount: { value: 1, provenance: 'measured', method: 'data-scan', confidence: 'exact' },
      byteSize: {
        value: 16,
        provenance: 'estimated',
        method: 'schema-width',
        confidence: 'low',
        basis: 'logical-payload',
      },
    },
  });
  stubE2eApi('GET', objectPath, ({ url }) => ({
    body:
      url.searchParams.get('kind') === 'schema-list'
        ? {
            kind: 'schema-list',
            schemas: [{ catalog: 'dvt', schema: 'raw', objectCount: 1 }],
            truncated: false,
          }
        : { kind: 'object-page', objects: [object], truncated: false },
  }));
}

export const unqualifiedOrders = 'SELECT orders.order_id FROM orders WHERE 1=1';

function proofError(sql: string): WorkspaceSqlFailure | null {
  if (sql === bareRelation)
    return { code: 'sql_invalid', message: 'The SQL statement is not an admitted SELECT.' };
  if (sql !== unqualifiedOrders) return null;
  const message = 'A table or table alias could not be resolved.';
  const startOffset = sql.lastIndexOf('orders');
  return {
    code: 'undefined_table',
    message,
    diagnostics: [{ message, startOffset, endOffset: startOffset + 'orders'.length }],
  };
}

function buildProofExecution(request: ExecuteWorkspaceSqlRequest): WorkspaceSqlExecution {
  const facts = {
    schemaVersion: 'workspace-sql-execution.v1',
    executionId,
    sql: request.sql,
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: connection.id,
      provider: 'postgres',
    },
    connectionName: connection.name,
    principalId: 'e2e-principal',
    startedAt: '2026-11-25T00:00:00.000Z',
    finishedAt: '2026-11-25T00:00:00.125Z',
    durationMs: 125,
    limit: request.limit,
  };
  const error = proofError(request.sql);
  const outcome = error
    ? { status: 'failed', rowCount: 0, truncated: false, columns: [], error }
    : {
        status: 'succeeded',
        rowCount: 1,
        truncated: false,
        columns: [{ name: 'order_id', type: 'integer', nullable: false }],
      };
  return WorkspaceSqlExecutionSchema.parse({ ...facts, ...outcome });
}

function prepareExecutions(): void {
  let execution: WorkspaceSqlExecution | undefined;
  stubE2eApi('POST', executionPath, ({ body }) => {
    const request = ExecuteWorkspaceSqlRequestSchema.parse(body);
    expect(request.connectionId).to.equal(connection.id);
    execution = buildProofExecution(request);
    const receipt = { schemaVersion: 'workspace-sql-execution-response.v1', execution };
    if (execution.status === 'failed') return { body: receipt };
    return {
      body: { ...receipt, result: { columns: execution.columns, rows: [{ values: ['7'] }] } },
    };
  });
  stubE2eApi('GET', executionPath, () => ({
    body: {
      schemaVersion: 'workspace-sql-execution-history.v1',
      executions:
        execution == null
          ? []
          : [
              execution,
              {
                ...execution,
                executionId: earlierExecutionId,
                sql: 'SELECT 7 AS order_id',
                principalId: 'earlier-principal',
                startedAt: '2026-11-24T00:00:00.000Z',
                finishedAt: '2026-11-24T00:00:00.125Z',
              },
            ],
      nextCursor: null,
    },
  }));
  stubE2eApi('GET', `${executionPath}/${executionId}`, () => ({
    body: { schemaVersion: 'workspace-sql-execution-detail.v1', execution },
  }));
}

function prepareModelSql(draft: WorkspaceGraphAuthoringDraft): void {
  const model = draft.nodes.find((node) => node.id === 'dvt-transform-1')!;
  const source = draft.nodes.find((node) => node.id === 'source-1')!;
  const authority = DvtTransformAuthoringAuthorityV1Schema.parse(
    model.metadata?.transformAuthoring
  );
  const sourceRef = ConnectedSourceRefSchema.parse(source.metadata?.connectedSourceRef);
  const sql = 'SELECT order_id, total FROM raw.orders';
  stubE2eJsonApi(
    'GET',
    `/workspace/graph/canvases/${draft.canvas.id}/transforms/${model.id}/sql`,
    TransformSqlProjectionResponseSchema.parse({
      schemaVersion: 'canvas-transform-sql-projection.v1',
      canvasId: draft.canvas.id,
      transformNodeId: model.id,
      draftRevision: 'rev-e2e-graph-ready',
      semanticPlanSha256: authority.semanticDocument.semanticPlan.sha256,
      sql,
      presentation: { status: 'unchanged', sql, steps: [] },
      provenance: { sourceRefs: [sourceRef] },
    })
  );
}

function prepareFiles(): void {
  const content = 'SELECT 99 AS recovered';
  const path = 'operations/recovered.sql';
  stubE2eJsonApi('GET', '/workspace/files', [{ path, name: 'recovered.sql', kind: 'file' }]);
  stubE2eJsonApi('GET', `/workspace/files/${encodeURIComponent(path)}`, {
    path,
    name: 'recovered.sql',
    language: 'sql',
    content,
    contentSha256: sha256HexUtf8(content),
    lastModified: '2026-11-25T00:00:00.000Z',
  });
  stubE2eJsonApi('GET', `/workspace/file-history/${encodeURIComponent(path)}`, []);
}

export function prepareWorksheet(
  connections?: Parameters<typeof prepareWarehouse>[0],
  hasDbtModel = false
): void {
  stubShellBootstrapApis({
    scopes: [
      'workspace:graph-draft:view',
      'workspace:graph-draft:save',
      'run:list',
      'workspace:files:view',
      'workspace:files:save',
      'workspace:source-import:view',
      'workspace:sql:execute',
      'workspace:sql-history:view',
    ],
  });
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE, { ...E2E_PROJECT_WORKSPACE, environmentId: 'qa' }],
  });
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: { dvt: { available: true }, ...(hasDbtModel ? { dbt: { available: true } } : {}) },
  });
  const draft = stubStatefulCanvasDraftAuthoring({ authoringGenerated: true });
  prepareWarehouse(connections);
  prepareExecutions();
  prepareModelSql(draft);
  if (!hasDbtModel) prepareFiles();
}
