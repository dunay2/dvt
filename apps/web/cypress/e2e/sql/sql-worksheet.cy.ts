/** Real Chrome/Monaco interactions; controlled HTTP facts isolate the independent worksheet contract. */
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
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

import { stubStatefulCanvasDraftAuthoring } from '../../support/canvasDraftAuthoring';
import { revealOperationalDrawer } from '../../support/canvasExecutionSelection';
import {
  getE2eApiCalls,
  stubE2eApi,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import { registerLiteralModelConversionJourney } from '../../support/literalModelConversion';
import { pressNativeKey } from '../../support/nativeKeyboard';
import {
  E2E_PROJECT_WORKSPACE,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

const editor = '[data-slot="sql-worksheet-editor"] .monaco-editor';
const executionPath = '/workspace/sql/executions';
const bareRelation = '"raw"."orders"';
const objectPath = '/workspace/warehouse/connections/warehouse-a/objects';
const executionId = `1795478400000-${'a'.repeat(32)}-00000000-0000-4000-8000-000000000001`;
const locator = {
  kind: 'relation',
  catalog: 'dvt',
  schema: 'raw',
  name: 'orders',
  relationType: 'table',
} as const;
const connection = {
  id: 'warehouse-a',
  name: 'SQL proof warehouse',
  type: 'postgres',
  database: 'dvt',
} as const;

function prepareWarehouse(): void {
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
  stubE2eJsonApi('GET', '/workspace/warehouse/connections', [connection]);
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
  const outcome =
    request.sql === bareRelation
      ? {
          status: 'failed',
          rowCount: 0,
          truncated: false,
          columns: [],
          error: { code: 'sql_invalid', message: 'The SQL statement is not an admitted SELECT.' },
        }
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
                executionId: `1795392000000-${'a'.repeat(32)}-00000000-0000-4000-8000-000000000002`,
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

function prepareWorksheet(): void {
  stubShellBootstrapApis({
    scopes: [
      'workspace:graph-draft:view',
      'workspace:graph-draft:save',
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
    plugins: { dvt: { available: true } },
  });
  const draft = stubStatefulCanvasDraftAuthoring({ authoringGenerated: true });
  prepareWarehouse();
  prepareExecutions();
  prepareModelSql(draft);
  prepareFiles();
}

function visitWorksheet(path = '/sql', language: 'en' | 'es' = 'en'): void {
  cy.viewport(1280, 800);
  visitWithE2eWorkspaceSession(path, {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language }, version: 0 })
      );
    },
  });
}

function typeSql(sql: string): void {
  cy.get(`${editor} .view-lines`).click(350, 9);
  cy.get(`${editor} textarea.inputarea`).should('be.focused');
  cy.then(() =>
    Cypress.automation('remote:debugger:protocol', {
      command: 'Input.insertText',
      params: { text: sql },
    })
  );
}

function assertEditorContains(sql: string): void {
  cy.get(`${editor} .view-lines`).should(($lines) => {
    expect($lines.text().replaceAll('\u00a0', ' ')).to.contain(sql);
  });
}

function undoSqlEdit(): void {
  cy.get(`${editor} .view-lines`).click(350, 9);
  cy.get(`${editor} textarea.inputarea`).should('be.focused');
  const key = { key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90, nativeVirtualKeyCode: 90 };
  const modifiers = Cypress.platform === 'darwin' ? 4 : 2;
  cy.then(async () => {
    await Cypress.automation('remote:debugger:protocol', {
      command: 'Input.dispatchKeyEvent',
      params: { ...key, type: 'rawKeyDown', modifiers },
    });
    await Cypress.automation('remote:debugger:protocol', {
      command: 'Input.dispatchKeyEvent',
      params: { ...key, type: 'keyUp', modifiers: 0 },
    });
  });
}

function dragReference(source: string): void {
  const dataTransfer = new DataTransfer();
  cy.get(source).should('have.attr', 'draggable', 'true').trigger('dragstart', { dataTransfer });
  cy.get(`${editor} .view-lines`).then(($target) => {
    const rect = $target[0]!.getBoundingClientRect();
    const event = { dataTransfer, clientX: rect.left + 400, clientY: rect.top + 9 };
    cy.wrap($target).trigger('dragover', event).trigger('drop', event);
  });
}

function expectHighlightedOutputTab(panel: string, label: string): void {
  cy.get(panel)
    .contains('button[aria-pressed="true"]', label)
    .invoke('css', 'background-color')
    .should('not.equal', 'rgba(0, 0, 0, 0)');
}

function viewExecutionMetrics(): void {
  cy.get('[data-slot="sql-worksheet-output"]')
    .contains('button', /^Metrics$/)
    .click();
  const panel = '[data-slot="sql-worksheet-output"][data-panel="metrics"]';
  expectHighlightedOutputTab(panel, 'Metrics');
  cy.get(panel).find('dl').should('contain.text', 'Median duration (completed)125 ms');
  cy.get(panel)
    .find('ol')
    .should('contain.text', '"raw"."orders"')
    .find('li')
    .first()
    .should(($row) => {
      const row = $row[0]!;
      const view = row.ownerDocument.defaultView!;
      const button = row.querySelector('button')!;
      expect(view.getComputedStyle(row.querySelector('code')!).fontSize).to.equal('10px');
      expect(row.getBoundingClientRect().height).to.be.at.most(30);
      expect(button.getBoundingClientRect().height).to.be.at.least(24);
      expect(view.getComputedStyle(button).borderTopWidth).to.equal('0px');
    });
  cy.get(panel).screenshot('sql-worksheet-metrics');
  cy.viewport(760, 720);
  cy.get(panel)
    .find('ol')
    .should(($list) => {
      const list = $list[0]!;
      expect(list.scrollWidth).to.be.at.most(list.clientWidth);
    })
    .find('button')
    .first()
    .should('be.visible');
  cy.viewport(1280, 800);
}

function recoverHistory(original: HTMLElement): void {
  viewExecutionMetrics();
  cy.get('[data-slot="sql-worksheet-output"]')
    .contains('button', /^History$/)
    .click();
  const panel = '[data-slot="sql-worksheet-output"][data-panel="history"]';
  expectHighlightedOutputTab(panel, 'History');
  cy.get(panel).find('ol').should('contain.text', '"raw"."orders"');
  cy.get(panel).find('li').first().should('contain.text', 'Run by e2e-principal');
  cy.get(panel).find('li').last().should('contain.text', 'Run by earlier-principal');
  cy.then(() => {
    expect(getE2eApiCalls(executionPath, 'GET')).to.have.length(1);
  });
  cy.get(panel).should(($panel) => {
    const output = $panel[0]!;
    const tab = output.querySelector('button[aria-pressed="true"]')!;
    const view = output.ownerDocument.defaultView!;
    const [first, second] = output.querySelectorAll('li');
    expect(view.getComputedStyle(tab).fontSize).to.equal('11px');
    expect(view.getComputedStyle(first!.querySelector('pre')!).fontSize).to.equal('10px');
    expect(view.getComputedStyle(first!).backgroundImage).to.equal('none');
    expect(view.getComputedStyle(second!).backgroundImage).to.include('linear-gradient');
    expect(output.getBoundingClientRect().height).to.be.lessThan(160);
    expect(first!.getBoundingClientRect().height).to.be.lessThan(60);
  });
  cy.get(panel).screenshot('compact-sql-history');
  cy.then(() => {
    const historyReads = getE2eApiCalls(executionPath, 'GET').length;
    cy.get(panel).find('button[aria-label="Refresh history"]').click();
    cy.wrap(null).should(() => {
      expect(getE2eApiCalls(executionPath, 'GET')).to.have.length(historyReads + 1);
    });
  });
  cy.get(panel).contains('pre', '"raw"."orders"').dblclick();
  waitForE2eApiCall(`${executionPath}/${executionId}`, 'GET');
  expectHighlightedOutputTab('[data-slot="sql-worksheet-output"][data-panel="results"]', 'Results');
  cy.get(editor).should(($current) => {
    expect($current[0]).to.equal(original);
  });
  cy.get(`${editor} .view-lines`).should('contain.text', '"raw"."orders"');
  const receipt = 'button[aria-label="Restored query. Execution details"]';
  cy.get('[data-slot="sql-worksheet-output"][data-fit="true"]')
    .should(($panel) => {
      expect($panel[0]!.getBoundingClientRect().height).to.be.lessThan(50);
    })
    .screenshot('restored-query-toolbar');
  cy.contains('Run this SQL again to see rows.').should('not.exist');
  cy.get(receipt).click();
  cy.get('[role="dialog"][aria-label="Execution details"]')
    .should('contain.text', 'Run this SQL again to see rows.')
    .and('contain.text', '125 ms');
  cy.press(Cypress.Keyboard.Keys.ESC);
  cy.focused().should('match', receipt);
  cy.then(() => {
    expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(1);
    expect(getE2eApiCalls(`${executionPath}/${executionId}`, 'GET')).to.have.length(1);
  });
}

function recoverFile(original: HTMLElement): void {
  cy.get('button[aria-label="SQL files and Git"]').click();
  cy.get('[role="dialog"]').within(() => {
    cy.contains('label', 'Saved queries').find('select').select('operations/recovered.sql');
    cy.contains('button', 'Replace editor text').click();
    cy.get('[data-slot="code-file-version-history"]').should('be.visible');
  });
  waitForE2eApiCall('/workspace/file-history/operations%2Frecovered.sql', 'GET');
  cy.press(Cypress.Keyboard.Keys.ESC);
  cy.get(editor).should(($current) => {
    expect($current[0]).to.equal(original);
  });
  assertEditorContains('SELECT 99 AS recovered');
}

function expectDisconnectedToolbar(): void {
  const picker = '[data-slot="sql-worksheet-connection"]';
  cy.get(picker).should('have.attr', 'data-missing', 'true').find('svg').should('be.visible');
  cy.get(picker).find('select').focus().should('be.focused');
  cy.get('[role="tooltip"]').should('not.exist');
  cy.get(picker).find('select').blur();
  cy.get('[data-slot="sql-worksheet-toolbar"]').should(($toolbar) =>
    expect($toolbar[0]!.getBoundingClientRect().height).to.be.lessThan(46)
  );
  cy.contains('Database objects').should('not.exist');
  cy.get('[data-slot="canvas-explorer-panel"]').should('not.contain.text', 'Choose a connection');
  cy.screenshot('sql-worksheet-disconnected', { capture: 'fullPage' });
}

function verifyNarrowWorksheet(): void {
  cy.viewport(820, 720);
  cy.get('[data-slot="sql-worksheet-toolbar"]').should(($toolbar) => {
    const toolbar = $toolbar[0]!;
    expect(toolbar.scrollWidth).to.be.at.most(toolbar.clientWidth);
  });
  cy.get('button[aria-label="Execution history"]').should('be.visible');
  cy.screenshot('sql-worksheet-narrow', { capture: 'viewport' });
  cy.viewport(1280, 800);
}

function verifyExplorerFocus(): void {
  const toggle = '#sql-worksheet-explorer-toggle';
  cy.get('[data-slot="canvas-explorer-panel"] button[aria-label="Close explorer"]').focus();
  cy.press(Cypress.Keyboard.Keys.SPACE);
  cy.get(toggle).should('be.focused').and('have.attr', 'aria-expanded', 'false');
  cy.press(Cypress.Keyboard.Keys.SPACE);
  cy.get(toggle).should('be.focused').and('have.attr', 'aria-expanded', 'true');
}

function canvasSqlDrawerTab(
  id: 'sql' | 'sql:results' | 'sql:history' | 'sql:metrics'
): Cypress.Chainable<JQuery<HTMLElement>> {
  return cy.get(`[data-slot="bottom-operational-drawer-tab"][data-tab="${id}"]`);
}

function inspectCanvasSqlExecution(sql: string): void {
  canvasSqlDrawerTab('sql:results').should('have.attr', 'aria-selected', 'true');
  cy.get('[data-slot="sql-worksheet-results"] tbody').should('contain.text', '7');
  cy.get('[data-slot="sql-worksheet-results"] button[aria-label="Execution details"]').click();
  cy.get('[role="dialog"][aria-label="Execution details"]').should('contain.text', '125 ms');
  cy.press(Cypress.Keyboard.Keys.ESC);
  cy.screenshot('canvas-sql-results', { capture: 'viewport' });
  canvasSqlDrawerTab('sql:history').focus();
  cy.press(Cypress.Keyboard.Keys.RIGHT);
  canvasSqlDrawerTab('sql:metrics').should('be.focused').and('have.attr', 'aria-selected', 'true');
  cy.get('[data-slot="sql-worksheet-metrics"] dl').should('contain.text', '125 ms');
  cy.get('[data-slot="sql-worksheet-metrics"] li button').first().focus().should('be.focused');
  pressNativeKey('Enter');
  waitForE2eApiCall(`${executionPath}/${executionId}`, 'GET');
  canvasSqlDrawerTab('sql').should('have.attr', 'aria-selected', 'true');
  assertEditorContains(sql);
  cy.then(() => {
    expect(getE2eApiCalls(executionPath, 'GET')).to.have.length(1);
    expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(1);
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
  });
}

describe('independent SQL worksheet', () => {
  beforeEach(prepareWorksheet);
  registerLiteralModelConversionJourney();

  it('filters contextual SELECT alternatives and executes only the explicitly submitted query', () => {
    visitWorksheet('/sql', 'es');
    cy.get('[data-slot="sql-worksheet-connection"] select').select(connection.id);
    typeSql(bareRelation);
    cy.get('button[aria-label="Ejecutar consulta"]').click();
    const help = '[data-slot="sql-worksheet-select-help"]';
    cy.get(help)
      .find('[role="alert"]')
      .should('have.text', 'Añade un SELECT para consultar esta relación.');
    cy.contains('The SQL statement is not an admitted SELECT.').should('not.exist');
    cy.contains('button', 'Completar SELECT').click();
    cy.get(help)
      .contains('button', /^SELECT \*$/)
      .should('be.visible');
    cy.get(help)
      .contains('button', /^SELECT 1$/)
      .should('be.visible');
    cy.get(help)
      .contains('button', /^SELECT DISTINCT \*$/)
      .should('be.visible');
    cy.get(help)
      .contains('button', /^SELECT "order_id"$/)
      .should('be.visible');
    cy.screenshot('sql-worksheet-select-alternatives', { capture: 'viewport' });
    cy.get(help).find('input').type('distinct tot');
    cy.get(help).find('li').should('have.length', 1);
    assertEditorContains(bareRelation);
    cy.get(help).contains('button', 'SELECT DISTINCT "total"').should('be.visible');
    cy.get(help).find('input').should('be.focused');
    pressNativeKey('Enter');
    const selected = `SELECT DISTINCT "total" FROM ${bareRelation};`;
    assertEditorContains(selected);
    cy.get(help).should('not.exist');
    cy.get('[data-slot="sql-worksheet-results"] [role="alert"]').should('not.exist');
    cy.get(`${editor} textarea.inputarea`).should('be.focused');
    cy.then(() => {
      expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(1);
      const searches = getE2eApiCalls(objectPath, 'GET').filter(
        ({ url }) => url.searchParams.get('kind') === 'name-search'
      );
      expect(searches).to.have.length(1);
    });
    cy.get('button[aria-label="Ejecutar consulta"]').click();
    cy.get('[data-slot="sql-worksheet-results"] tbody').should('contain.text', '7');
    cy.then(() => {
      const requests = getE2eApiCalls(executionPath, 'POST');
      expect(
        requests.map(({ body }) => ExecuteWorkspaceSqlRequestSchema.parse(body).sql)
      ).to.deep.equal([bareRelation, selected]);
    });
    undoSqlEdit();
    cy.get(help).should('be.visible');
    cy.get(`${editor} .view-lines`).should('have.text', bareRelation);
  });

  it('runs and restores SQL in sibling Canvas tabs and preserves an independent laboratory', () => {
    const sql = 'SELECT 7 AS order_id';
    visitWorksheet('/canvas');
    waitForE2eApiCall('/workspace/graph/draft', 'GET');
    revealOperationalDrawer();
    canvasSqlDrawerTab('sql').click();
    cy.contains('label', 'Connection').find('select').select(connection.id);
    typeSql(sql);
    cy.get(editor).as('drawerSqlEditor', { type: 'static' });
    cy.screenshot('canvas-sql-console', { capture: 'viewport' });
    cy.get('button[aria-label="Run query"]').click();
    waitForE2eApiCall(executionPath, 'POST');
    cy.location('pathname').should('eq', '/canvas');
    inspectCanvasSqlExecution(sql);
    cy.get('@drawerSqlEditor').should('be.visible');
    cy.get('[data-slot="bottom-operational-drawer-close"]').click();
    revealOperationalDrawer();
    assertEditorContains(sql);
    cy.get('[data-slot="shell-model-sql-command"]').click();
    cy.location('pathname').should('eq', '/sql');
    cy.get(`${editor} .view-lines`).should('not.contain.text', sql);
    cy.get('[data-slot="bottom-operational-drawer"]').should('not.exist');
  });

  it('clears the Canvas SQL buffer and rows when the active environment changes', () => {
    const sql = 'SELECT 7 AS order_id';
    visitWorksheet('/canvas');
    waitForE2eApiCall('/workspace/graph/draft', 'GET');
    revealOperationalDrawer();
    canvasSqlDrawerTab('sql').click();
    cy.contains('label', 'Connection').find('select').select(connection.id);
    typeSql(sql);
    cy.get('button[aria-label="Run query"]').click();
    cy.get('[data-slot="sql-worksheet-results"] tbody').should('contain.text', '7');

    cy.get('[data-slot="shell-workspace-scope-trigger"]').click();
    cy.get('[data-slot="shell-workspace-scope-selector"]').within(() => {
      cy.get('select[name="environmentId"]').select('qa');
      cy.get('button[type="submit"]').click();
    });
    cy.get('[data-slot="shell-workspace-breadcrumb"]')
      .find('[aria-current="location"]')
      .should('have.text', 'qa');
    revealOperationalDrawer();
    canvasSqlDrawerTab('sql:results').click();
    cy.get('[data-slot="sql-worksheet-results"] table').should('not.exist');
    canvasSqlDrawerTab('sql').click();
    cy.get(`${editor} .view-lines`).should('not.contain.text', sql);
    cy.contains('label', 'Connection').find('select').should('have.value', '');
  });

  it('opens the original SQL activity without a selected Model and runs a dragged object in the same editor', () => {
    visitWorksheet('/canvas');
    waitForE2eApiCall('/workspace/graph/draft', 'GET');
    cy.get('[data-slot="shell-model-sql-command"]').click();
    cy.location('pathname').should('eq', '/sql');
    cy.get('[data-slot="canvas-model-main-tab"]').should('not.exist');
    cy.get('[data-slot="canvas-relational-tree-workbench"]').should('not.exist');
    cy.get(editor).should(($editor) => {
      expect($editor[0]!.getBoundingClientRect().height).to.be.greaterThan(400);
    });
    expectDisconnectedToolbar();
    verifyNarrowWorksheet();
    verifyExplorerFocus();
    cy.get('button[aria-label="Run query"]').should('be.disabled');
    cy.contains('label', 'Connection').find('select').focus().select(connection.id);
    cy.contains('label', 'Connection').find('select').should('be.focused');
    cy.get('[data-slot="sql-worksheet-connection"]').should('have.attr', 'data-missing', 'false');
    typeSql('SELECT * FROM ');
    cy.contains('label', 'Schema')
      .find('select')
      .select(JSON.stringify(['dvt', 'raw']));
    dragReference(`[data-object-id="${buildRelationalSourceObjectId(locator)}"]`);
    cy.get(`${editor} .view-lines`).should('contain.text', '"raw"."orders"');
    cy.get('button[aria-label="Run query"]').click();
    waitForE2eApiCall(executionPath, 'POST');
    cy.get('[data-slot="sql-worksheet-results"]').should('contain.text', '7');
    cy.screenshot('sql-worksheet-results', { capture: 'fullPage' });
    cy.contains('125 ms').should('not.exist');
    cy.get('button[aria-label="Execution details"]').click();
    cy.get('[role="dialog"][aria-label="Execution details"]').should('contain.text', '125 ms');
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get(editor).then(($editor) => {
      recoverHistory($editor[0]!);
      recoverFile($editor[0]!);
    });
    cy.then(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
    });
  });

  it('drags an authorized Model SQL projection and requires a neutral explicit conversion destination', () => {
    visitWorksheet();
    cy.contains('label', 'Connection').find('select').select(connection.id);
    typeSql('SELECT * FROM ');
    dragReference('[data-element-id="dvt-transform-1"]');
    waitForE2eApiCall(
      '/workspace/graph/canvases/main-canvas/transforms/dvt-transform-1/sql',
      'GET'
    );
    assertEditorContains('SELECT order_id, total FROM raw.orders');
    assertEditorContains('model_');
    cy.get('button[aria-label="Convert to model"]').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[name="worksheet-model-destination"]:checked').should('have.length', 0);
      cy.contains('label', 'Active Canvas').find('input').check();
      cy.contains('label', 'Model name').should('be.visible');
      cy.contains('label', 'dbt project file').find('input').check();
      cy.contains('Select a project with current dbt file authority.').should('be.visible');
    });
    cy.then(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
      expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(0);
    });
  });
});
