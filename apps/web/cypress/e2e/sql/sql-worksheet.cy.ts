/** Real Chrome/Monaco interactions; controlled HTTP facts isolate the independent worksheet contract. */
import { ExecuteWorkspaceSqlRequestSchema, buildRelationalSourceObjectId } from '@dvt/contracts';

import { revealOperationalDrawer } from '../../support/canvasExecutionSelection';
import { stubDbtModelPublication } from '../../support/dbtModelComposition';
import {
  getE2eApiCalls,
  installE2eApiFetchStub,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import { registerLiteralModelConversionJourney } from '../../support/literalModelConversion';
import { pressNativeKey, replaceNativeEditorText } from '../../support/nativeKeyboard';
import {
  bareRelation,
  unqualifiedOrders,
  connection,
  earlierExecutionId,
  editWarehouseConnection,
  executionId,
  executionPath,
  locator,
  objectPath,
  prepareWorksheet,
} from '../../support/sqlWorksheetScenario';
import { openExplorerPanel } from '../../support/workbenchExplorer';
import {
  E2E_PROJECT_WORKSPACE,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

const editor = '[data-slot="sql-worksheet-editor"] .monaco-editor:visible';
const runQueryButton = 'button[aria-label="Run query"]';
const nativeModelRow = '[data-element-id="dvt-transform-1"]';
const draftPath = '/workspace/graph/draft';
const connectionSelect = '[data-slot="sql-worksheet-connection"] select';

function stubSqlProjectCatalog(): void {
  const { tenantId, projectId, environmentId, projectName } = E2E_PROJECT_WORKSPACE;
  stubE2eJsonApi('GET', '/projects', {
    tenants: [{ tenantId, canCreateProject: true }],
    projects: [{ tenantId, projectId, name: projectName, environmentIds: [environmentId] }],
    integrityFindings: [],
  });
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

const workbenchDivider = '[data-panel-resize-handle-id="workbench-divider"]';
function dragWorkbenchDivider(percentage: number): void {
  cy.window().then((window) => {
    const handle = window.document.querySelector<HTMLElement>(workbenchDivider)!;
    const rect = handle.getBoundingClientRect();
    const group = handle.parentElement!.getBoundingClientRect();
    const end = group.left + (group.width * percentage) / 100;
    function pointer(
      target: EventTarget,
      type: 'pointerdown' | 'pointermove' | 'pointerup',
      clientX: number,
      buttons: number
    ): void {
      target.dispatchEvent(
        new window.PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: 'mouse',
          isPrimary: true,
          clientX,
          clientY: rect.top + rect.height / 2,
          button: 0,
          buttons,
        })
      );
    }
    pointer(handle, 'pointerdown', rect.left + rect.width / 2, 1);
    cy.get(workbenchDivider).should('have.attr', 'data-resize-handle-state', 'drag');
    cy.then(() => pointer(window.document.body, 'pointermove', end, 1));
    cy.get(workbenchDivider).should(($el) =>
      expect($el[0]!.getBoundingClientRect().x).to.be.closeTo(end, 5)
    );
    cy.then(() => pointer(window, 'pointerup', end, 0));
  });
}

function expectCardsInFrame(): void {
  cy.get('[data-document="canvas"] .react-flow__renderer:visible')
    .first()
    .should(($frame) => {
      const bounds = $frame[0]!.getBoundingClientRect();
      const nodes = $frame.find('.react-flow__node');
      expect(nodes.length).to.be.greaterThan(1);
      nodes.each((_, node) => {
        const rect = node.getBoundingClientRect();
        expect(rect.left).to.be.at.least(bounds.left);
        expect(rect.right).to.be.at.most(bounds.right);
      });
    });
}

function checkComparisonWidths(): void {
  const left = '[data-document="canvas"]';
  cy.viewport(1642, 800);
  cy.get('[data-slot="canvas-explorer-panel"]:visible').should('have.length', 1);
  cy.get('[data-slot="canvas-explorer-panel"]:visible').should(($panel) => {
    const rect = $panel[0]!.getBoundingClientRect();
    expect(rect.left).to.be.lessThan(100);
    expect(rect.width).to.be.at.least(220);
  });
  expectCardsInFrame();
  cy.screenshot('workbench-comparison', { capture: 'viewport' });
  cy.viewport(860, 644);
  cy.get(left).should('not.be.visible');
}

function expectDocumentChoices(modelLabel: 'Model' | 'Modelo'): void {
  cy.get('[data-slot="document-choices"] button').should(($items) => {
    expect($items.toArray().map((item) => item.textContent)).to.deep.equal([
      'Flow',
      modelLabel,
      'SQL',
    ]);
  });
}

function newWorksheet(): void {
  const bar = '[data-slot="workbench-document-strip"]';
  cy.get(bar + ' button[aria-label="New worksheet"]').should('not.exist');
  cy.get(bar + ' button[aria-label="New"]')
    .should('have.length', 1)
    .click();
  expectDocumentChoices('Model');
  cy.contains('[data-slot="document-choices"] button', /^SQL$/).click();
}

function typeSql(sql: string): void {
  cy.get(`${editor} .view-lines`).click(350, 9);
  cy.get(`${editor} textarea.inputarea`).should('be.focused');
  insertNativeSql(sql);
}

function insertNativeSql(sql: string): void {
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

function openWorksheetTab(label: 'History' | 'Metrics'): void {
  if (label === 'History' || label === 'Metrics') cy.get(`button[aria-label="${label}"]`).click();
  cy.contains('[role="tab"]', new RegExp(`^${label}$`))
    .click()
    .should('have.attr', 'aria-selected', 'true')
    .invoke('css', 'background-color')
    .should('not.equal', 'rgba(0, 0, 0, 0)');
}

function viewExecutionMetrics(): void {
  openWorksheetTab('Metrics');
  const panel = '[data-slot="sql-worksheet-output"][data-panel="metrics"]';
  cy.get(editor).should('not.exist');
  cy.get('[role="dialog"][aria-label="Execution details"]').should('not.exist');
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

function expectVisibleHistoryFacts(panel: string): void {
  cy.get(panel)
    .find('li')
    .first()
    .within(() => {
      cy.contains('[data-outcome="succeeded"]', 'Succeeded').should('be.visible');
      cy.contains('span', /^1 row$/).should('be.visible');
      cy.contains('span', 'Run by e2e-principal').should('be.visible');
    });
}

function inspectHistory(): void {
  openWorksheetTab('History');
  const panel = '[data-slot="sql-worksheet-output"][data-panel="history"]';
  cy.get(editor).should('not.exist');
  cy.get(panel).find('ol').should('contain.text', '"raw"."orders"');
  expectVisibleHistoryFacts(panel);
  cy.get(panel).find('li').last().should('contain.text', 'Run by earlier-principal');
  cy.get(panel)
    .contains('pre span', '/* History note */')
    .should('have.css', 'color', 'rgb(34, 197, 94)');
  cy.then(() => {
    expect(getE2eApiCalls(executionPath, 'GET')).to.have.length(1);
  });
  cy.get(panel).should(($panel) => {
    const output = $panel[0]!;
    const view = output.ownerDocument.defaultView!;
    const [first, second] = output.querySelectorAll('li');
    expect(view.getComputedStyle(first!.querySelector('pre')!).fontSize).to.equal('10px');
    expect(view.getComputedStyle(first!).backgroundImage).to.equal('none');
    expect(view.getComputedStyle(second!).backgroundImage).to.include('linear-gradient');
    expect(output.getBoundingClientRect().height).to.be.greaterThan(400);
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
}

function openHistoryExecution(): void {
  const panel = '[data-slot="sql-worksheet-output"][data-panel="history"]';
  cy.get(panel).contains('button', 'Open SQL in a new tab').should('be.visible');
  cy.get(panel).contains('pre span', '/* History note */').dblclick();
  waitForE2eApiCall(`${executionPath}/${executionId}`, 'GET');
  cy.contains('[role="tab"][aria-selected="true"]', 'Recovered SQL 1').should('be.visible');
  assertEditorContains('/* History note */ SELECT * FROM "raw"."orders"');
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

function reopenExecutionFromMetrics(): void {
  openWorksheetTab('Metrics');
  cy.get('[data-panel="metrics"]').contains('li code', '"raw"."orders"').dblclick();
  cy.contains('[role="tab"][aria-selected="true"]', 'Recovered SQL 1').should('be.visible');
  cy.get('[data-slot="workbench-document-strip"]')
    .find('[role="tab"][aria-selected="true"]')
    .should('have.length', 1);
  cy.then(() => {
    expect(getE2eApiCalls(`${executionPath}/${executionId}`, 'GET')).to.have.length(1);
  });
}

function rejectUnavailableExecution(): void {
  const missing = `${executionPath}/${earlierExecutionId}`;
  cy.then(() => stubE2eJsonApi('GET', missing, {}, { statusCode: 404 }));
  openWorksheetTab('History');
  cy.get('[data-panel="history"]')
    .contains('li', 'SELECT 7 AS order_id')
    .contains('button', 'Open SQL in a new tab')
    .click();
  cy.contains('[role="alert"]', 'The execution could not be opened.')
    .contains('button', 'Retry')
    .click();
  cy.wrap(null).should(() => {
    expect(getE2eApiCalls(missing, 'GET')).to.have.length(2);
  });
  cy.get('button[aria-label="Close SQL tab · Recovered SQL 2"]').click();
  cy.contains('[role="tab"][aria-selected="true"]', 'SQL editor').should('be.focused');
}

function recoverHistory(original: HTMLElement): void {
  cy.get(`${editor} textarea.inputarea`).focus();
  pressNativeKey('Home');
  insertNativeSql('/* Draft only */ ');
  assertEditorContains('/* Draft only */ /* History note */');
  cy.get('button[aria-label="Execution details"]:visible').click();
  cy.get('[role="dialog"][aria-label="Execution details"]').should('be.visible');
  viewExecutionMetrics();
  inspectHistory();
  openHistoryExecution();
  reopenExecutionFromMetrics();
  rejectUnavailableExecution();
  cy.get(editor).should(($current) => expect($current[0]).to.equal(original));
  assertEditorContains('/* Draft only */ /* History note */');
  cy.get(`${editor} textarea.inputarea`).focus();
  insertNativeSql('/* Same cursor */ ');
  assertEditorContains('/* Draft only */ /* Same cursor */ /* History note */');
  cy.get('[data-slot="sql-worksheet-results"]:visible').should('contain.text', '7');
}

function recoverFile(original: HTMLElement): void {
  cy.get('button[aria-label="SQL files and Git"]:visible').click();
  cy.get('[role="dialog"]').within(() => {
    cy.contains('label', 'Server files').find('select').select('operations/recovered.sql');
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
  cy.get('button[aria-label="History"]').should('be.visible');
  cy.screenshot('sql-worksheet-narrow', { capture: 'viewport' });
  cy.viewport(1280, 800);
}

function verifyExplorerFocus(): void {
  const toggle = '#sql-worksheet-explorer-toggle';
  cy.get(
    '[data-slot="comparison-explorer"] [data-slot="canvas-explorer-panel"] button[aria-label="Close explorer"]'
  ).focus();
  cy.press(Cypress.Keyboard.Keys.SPACE);
  cy.get(toggle).should('be.focused').and('have.attr', 'aria-expanded', 'false');
  cy.press(Cypress.Keyboard.Keys.SPACE);
  cy.get(toggle).should('be.focused').and('have.attr', 'aria-expanded', 'true');
}

function canvasSqlDrawerTab(
  id: 'sql' | 'sql:history' | 'sql:metrics'
): Cypress.Chainable<JQuery<HTMLElement>> {
  return cy.get(`[data-slot="bottom-operational-drawer-tab"][data-tab="${id}"]`);
}

function assertReturnedRows(): void {
  cy.get('[data-slot="sql-worksheet-results"] tbody').should('contain.text', '7');
}

function inspectCanvasSqlExecution(sql: string): void {
  canvasSqlDrawerTab('sql').should('have.attr', 'aria-selected', 'true');
  cy.get('[data-slot="bottom-operational-drawer-tab"][data-tab="sql:results"]').should('not.exist');
  cy.get('[data-slot="sql-worksheet-editor"]')
    .should('be.visible')
    .next('[data-panel="results"]')
    .find('[data-slot="bottom-operational-data-grid"]')
    .should('be.visible');
  assertReturnedRows();
  cy.screenshot('canvas-sql-results', { capture: 'viewport' });
  cy.get('[data-slot="sql-worksheet-results"] button[aria-label="Execution details"]').click();
  cy.get('[role="dialog"][aria-label="Execution details"]').should('contain.text', '125 ms');
  cy.press(Cypress.Keyboard.Keys.ESC);
  canvasSqlDrawerTab('sql:history').click();
  expectVisibleHistoryFacts('section[aria-label="Execution history"]');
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
  });

  replaceNativeEditorText(editor, 'SELECT 42 AS draft');
  assertEditorContains('SELECT 42 AS draft');
  canvasSqlDrawerTab('sql:metrics').click();
  cy.get('[data-slot="sql-worksheet-metrics"]').contains('li code', sql).dblclick();
  canvasSqlDrawerTab('sql').should('have.attr', 'aria-selected', 'true');
  assertEditorContains(sql);
  cy.then(() => {
    expect(getE2eApiCalls(`${executionPath}/${executionId}`, 'GET')).to.have.length(2);
    expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(1);
    expect(getE2eApiCalls(draftPath, 'PUT')).to.have.length(0);
  });
}

function browseWorksheetExplorer(): void {
  const panel = '[data-slot="canvas-explorer-panel"]';
  const choose = (name: string): void => {
    cy.get(`${panel} button[aria-label="${name}"]`).click();
  };
  const connections = `${panel} [data-slot="canvas-explorer-connections"]`;
  cy.get(connections).should('not.exist');
  cy.contains(`${panel} summary`, 'Database objects').should('not.be.visible');
  const runsControl = `${panel} button[aria-label="Runs"]`;
  cy.get(runsControl).focus();
  cy.press(Cypress.Keyboard.Keys.SPACE);
  cy.get(runsControl).should('be.focused').and('have.attr', 'aria-pressed', 'true');
  cy.contains(`${panel} summary`, 'orders-42').click();
  cy.get(panel).should('contain.text', '125 ms').and('not.contain.text', 'other-environment');
  cy.get(panel).should(($panel) => {
    const filter = $panel[0]!.querySelector('[aria-label="Filter runs"]');
    expect(
      filter!.getBoundingClientRect().top - $panel[0]!.getBoundingClientRect().top
    ).to.be.within(0, 135);
  });
  cy.screenshot('explorer-runs-sql', { capture: 'viewport' });
  choose('Files and Git');
  cy.contains(`${panel} summary`, 'operations/recovered.sql').click();
  cy.get(panel).should('contain.text', 'No revisions yet.');
  choose('Explore connections and sources');
  cy.contains(`${panel} summary`, 'Database objects').should('be.visible');
  choose('Details: SQL proof warehouse');
  cy.get(panel).should('contain.text', 'dvt');
  choose('Configure connections');
  cy.get('[role="dialog"]:visible').should('contain.text', connection.name);
  cy.press(Cypress.Keyboard.Keys.ESC);
  cy.get('[role="dialog"]:visible').should('not.exist');
  choose('Explore flows and models');
  cy.get(connections).should('not.exist');
  cy.contains(`${panel} summary`, 'Database objects').should('not.be.visible');
}

describe('independent SQL worksheet', () => {
  beforeEach(() => prepareWorksheet());

  it('keeps one keyboard-accessible creation menu on the document strip', () => {
    visitWorksheet('/sql', 'es');
    cy.get('[data-slot="sql-worksheet-editor"]').should('be.visible');
    const plus = '[data-slot="workbench-document-strip"] button[aria-label="Nuevo"]';
    cy.get(plus).should('have.length', 1).focus().should('be.focused');
    pressNativeKey('Enter');
    expectDocumentChoices('Modelo');
    cy.screenshot('single-document-menu', { capture: 'viewport' });
    pressNativeKey('Escape');
    cy.get(plus).should('be.focused');
    cy.location('pathname').should('equal', '/sql');
  });

  registerLiteralModelConversionJourney();

  it('browses project activity without replacing the editor, results or route', () => {
    stubE2eJsonApi('GET', '/runs', {
      items: [
        {
          runId: 'orders-42',
          status: 'COMPLETED',
          startedAt: '2026-12-10T09:30:00Z',
          durationMs: 125,
          environmentId: E2E_PROJECT_WORKSPACE.environmentId,
        },
        { runId: 'other-environment', status: 'FAILED', environmentId: 'other' },
      ],
    });
    visitWorksheet();
    cy.get(connectionSelect).select(connection.id);
    const sql = 'SELECT 7 AS order_id';
    typeSql(sql);
    cy.get(runQueryButton).click();
    assertReturnedRows();
    cy.get(editor).as('originalEditor', { type: 'static' });
    cy.get(`${editor} textarea.inputarea`).focus();
    pressNativeKey('Home');
    pressNativeKey('End', { shift: true });
    cy.then(() => {
      expect(getE2eApiCalls('/runs', 'GET')).to.have.length(0);
    });
    browseWorksheetExplorer();
    cy.get('@originalEditor').should('be.visible');
    assertEditorContains(sql);
    assertReturnedRows();
    cy.get(`${editor} textarea.inputarea`).focus();
    insertNativeSql('SELECT 8');
    cy.get(`${editor} .view-lines`).should(($lines) => {
      expect($lines.text().replaceAll('\u00a0', ' ')).to.equal('SELECT 8');
    });
    cy.location('pathname').should('equal', '/sql');
    cy.then(() => {
      expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(1);
      expect(getE2eApiCalls('/runs', 'GET')).to.have.length(1);
    });
  });

  it('retains the selected query and its rows across Canvas and restores only split geometry', () => {
    stubSqlProjectCatalog();
    stubE2eJsonApi('GET', '/runs', { items: [] });
    visitWorksheet();
    cy.get(connectionSelect).select(connection.id);
    const sql = 'SELECT 7 AS order_id';
    typeSql(sql);
    cy.get(runQueryButton).click();
    assertReturnedRows();
    cy.get(editor).as('retainedWorksheet', { type: 'static' });
    cy.get(`${editor} textarea.inputarea`).focus();
    pressNativeKey('Home');
    pressNativeKey('End', { shift: true });
    cy.get('#shell-canvas-navigation').click();
    cy.get('[data-testid="canvas-viewport"]').should('be.visible');
    cy.contains('[data-slot="workbench-document-strip"] [role="tab"]', 'SQL editor').focus();
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.location('pathname').should('equal', '/sql');
    cy.get('@retainedWorksheet').should('be.visible');
    assertReturnedRows();
    assertEditorContains(sql);
    cy.get(`${editor} textarea.inputarea`).focus();
    insertNativeSql('SELECT 8');
    cy.get(`${editor} .view-lines`).should(($lines) =>
      expect($lines.text().replaceAll('\u00a0', ' ')).to.equal('SELECT 8')
    );
    const compare = '[data-slot="workbench-compare"]';
    const left = '[data-document="canvas"]';
    cy.get('[data-slot="canvas-explorer-panel"]:visible button[aria-label="Runs"]').click();
    const filter = '[aria-label="Filter runs"]:visible';
    cy.get(filter).type('orders-42');
    cy.get(compare).click();
    cy.get(left)
      .should('be.visible')
      .invoke('width')
      .then((width) => {
        cy.get(workbenchDivider).focus();
        cy.press(Cypress.Keyboard.Keys.RIGHT);
        cy.get(left).invoke('width').should('be.greaterThan', width);
      });
    dragWorkbenchDivider(42);
    checkComparisonWidths();
    cy.viewport(1280, 800);
    expectCardsInFrame();
    cy.get(filter).should('have.value', 'orders-42');
    assertReturnedRows();
    cy.get(left).should('be.visible');
    cy.window().should((win) => {
      const key = Object.keys(win.localStorage).find((item) =>
        item.startsWith('raven.workbench.layout.')
      );
      const layout = JSON.parse(win.localStorage.getItem(key!)!);
      expect(layout).to.have.keys(['split', 'left']);
      expect(layout.split).to.equal(true);
      expect(layout.left).to.be.lessThan(50);
    });
    cy.get(left)
      .invoke('width')
      .then((width) => {
        cy.on('window:before:load', installE2eApiFetchStub);
        cy.reload();
        cy.get(left).should('be.visible').invoke('width').should('be.closeTo', width, 2);
      });
    cy.get(compare).click();
    cy.get(left).should('not.be.visible');
    cy.then(() => {
      expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(1);
    });
  });

  it('keeps unsent secondary SQL and its selection across local data, runs and Canvas', () => {
    stubE2eJsonApi('GET', '/workspace/local-data/datasets', []);
    stubE2eJsonApi('GET', '/runs', { items: [] });
    visitWorksheet();
    newWorksheet();
    cy.get(connectionSelect + ':visible').select(connection.id);
    typeSql('SELECT 131213 AS borrador_qa');
    pressNativeKey('Home');
    pressNativeKey('End', { shift: true });
    const rail = '[data-slot="left-navigation-rail"]';
    for (const route of ['/local-data', '/runs', '/canvas']) {
      const target =
        route === '/canvas' ? '#shell-canvas-navigation' : rail + ' [href="' + route + '"]';
      cy.get(target).click();
      cy.location('pathname').should('equal', route);
      cy.get('[data-route-document="/sql"]').should('not.exist');
      cy.get('[data-slot="app-shell-main"]').should('not.have.attr', 'inert');
      cy.get(rail + ' [href="/sql"]').click();
      cy.get('[data-route-document="/sql"]').should('be.visible');
      cy.get('[data-slot="app-shell-main"]').should('not.have.attr', 'inert');
      cy.contains('[role="tab"][aria-selected="true"]', 'Query 1').should('be.visible');
      assertEditorContains('borrador_qa');
      cy.get(connectionSelect + ':visible').should('have.value', connection.id);
    }
    cy.window().then((window) => {
      window.focus();
    });
    cy.get(editor + ' textarea.inputarea')
      .focus()
      .should('be.focused');
    cy.document().should((document) => expect(document.hasFocus()).to.equal(true));
    insertNativeSql('SELECT 8');
    cy.get(editor + ' .view-lines').should(($lines) =>
      expect($lines.text().replaceAll('\u00a0', ' ')).to.equal('SELECT 8')
    );
    cy.then(() => expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(0));
  });

  it('resizes independent SQL documents and reopens the original draft after closing it', () => {
    visitWorksheet();
    typeSql('SELECT 42 AS primary_draft');
    cy.get('button[aria-label="Split SQL editor"]').click();
    const columns = '[data-slot="sql-worksheet-column"]';
    const text = '.monaco-editor .view-lines';
    cy.get(columns).should('have.length', 2);
    cy.get(columns).last().find(text).click(30, 8);
    insertNativeSql('SELECT 7 AS split_draft');
    cy.get(columns).first().find(text).should('contain.text', 'primary_draft');
    cy.get(columns).last().find(text).should('contain.text', 'split_draft');
    cy.get(columns)
      .first()
      .invoke('width')
      .then((before) => {
        cy.get('[data-slot="sql-worksheet-columns"] > [role="separator"]').focus();
        cy.press(Cypress.Keyboard.Keys.RIGHT);
        cy.get(columns).first().invoke('width').should('be.greaterThan', before);
      });
    cy.get('button[aria-label="Close SQL tab · SQL editor"]').click();
    cy.contains('[role="tab"][aria-selected="true"]', 'Query 1').should('be.focused');
    assertEditorContains('split_draft');
    cy.get('button[aria-label="Close SQL tab · Query 1"]').click();
    cy.contains('[role="alertdialog"] button', 'Keep editing').click();
    assertEditorContains('split_draft');
    cy.get('button[aria-label="Close SQL tab · Query 1"]').click();
    cy.contains('[role="alertdialog"] button', 'Close worksheet').click();
    cy.get(editor).should('not.exist');
    cy.get('button[aria-label="Reopen last closed worksheet"]').click();
    assertEditorContains('split_draft');
    newWorksheet();
    cy.contains('[role="tab"][aria-selected="true"]', 'Query 2').should('be.visible');
    cy.get('button[aria-label="Open SQL editor"]').click();
    assertEditorContains('primary_draft');
  });

  it('qualifies only the failed FROM reference on request and keeps the edit undoable', () => {
    visitWorksheet('/sql', 'es');
    cy.get(connectionSelect).select(connection.id);
    typeSql(unqualifiedOrders);
    const run = 'button[aria-label="Ejecutar consulta"]';
    cy.get(run).click();
    cy.contains('[role="alert"]', 'PostgreSQL no encuentra una tabla o un alias.').should(
      'be.visible'
    );
    const correct = 'Usar "raw"."orders"';
    cy.contains('button', correct).click();
    const qualified = 'SELECT orders.order_id FROM "raw"."orders" WHERE 1=1';
    assertEditorContains(qualified);
    cy.contains('button', correct).should('not.exist');
    undoSqlEdit();
    assertEditorContains(unqualifiedOrders);
    cy.contains('button', correct).click();
    cy.then(() => {
      expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(1);
    });
    cy.get(run).click();
    assertReturnedRows();
    cy.then(() => {
      const requests = getE2eApiCalls(executionPath, 'POST');
      expect(
        requests.map(({ body }) => ExecuteWorkspaceSqlRequestSchema.parse(body).sql)
      ).to.deep.equal([unqualifiedOrders, qualified]);
    });
  });

  it('filters contextual SELECT alternatives and executes only the explicitly submitted query', () => {
    visitWorksheet('/sql', 'es');
    cy.get(connectionSelect).select(connection.id);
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
    assertReturnedRows();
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

  it('shows Canvas SQL rows below the editor and preserves an independent laboratory', () => {
    const sql = 'SELECT 7 AS order_id';
    stubSqlProjectCatalog();
    visitWorksheet('/canvas');
    waitForE2eApiCall(draftPath, 'GET');
    revealOperationalDrawer();
    canvasSqlDrawerTab('sql').click();
    cy.get(connectionSelect).select(connection.id);
    typeSql(sql);
    cy.get(editor).as('drawerSqlEditor', { type: 'static' });
    cy.screenshot('canvas-sql-console', { capture: 'viewport' });
    cy.get(runQueryButton).click();
    waitForE2eApiCall(executionPath, 'POST');
    cy.location('pathname').should('eq', '/canvas');
    inspectCanvasSqlExecution(sql);
    cy.get('@drawerSqlEditor').should('be.visible');
    cy.get('[data-slot="bottom-operational-drawer-close"]').click();
    revealOperationalDrawer();
    assertEditorContains(sql);
    replaceNativeEditorText(editor, bareRelation);
    cy.get(runQueryButton).click();
    canvasSqlDrawerTab('sql').should('have.attr', 'aria-selected', 'true');
    cy.get('[data-slot="sql-worksheet-results"] [role="alert"]')
      .should('be.visible')
      .and('contain.text', 'The editor accepts one read-only SELECT.');
    cy.get('[data-slot="shell-model-sql-command"]').click();
    cy.location('pathname').should('eq', '/sql');
    cy.get(`${editor} .view-lines`).should('not.contain.text', bareRelation);
    cy.get('[data-slot="bottom-operational-drawer"]').should('not.exist');
    typeSql('SELECT 9');
    cy.get('[data-slot="left-navigation-rail"] a[href="/projects"]').click();
    cy.location('pathname').should('eq', '/projects');
    cy.go('back');
    assertEditorContains('SELECT 9');
    cy.go('back');
    revealOperationalDrawer();
    canvasSqlDrawerTab('sql').click();
    assertEditorContains(bareRelation);
    cy.get('[data-slot="sql-draft-saved"]').should('be.visible');
    cy.once('window:confirm', () => false);
    cy.contains('button', 'Open in SQL worksheet').click();
    cy.location('pathname').should('eq', '/canvas');
    cy.contains('button', 'Open in SQL worksheet').click();
    cy.location('pathname').should('eq', '/sql');
    assertEditorContains(bareRelation);
  });

  for (const path of ['/sql', '/canvas']) {
    it(`keeps the active draft while creating a connection in ${path}`, () => {
      prepareWorksheet([]);
      visitWorksheet(path);
      if (path === '/canvas') {
        waitForE2eApiCall(draftPath, 'GET');
        revealOperationalDrawer();
        canvasSqlDrawerTab('sql').click();
      }
      const sql = 'SELECT 7 AS order_id';
      typeSql(sql);
      cy.get('[data-slot="sql-draft-saved"]').should('be.visible');
      cy.contains('button', 'Add connection to e2e-env').click();
      cy.location('pathname').should('eq', path);
      cy.get('[data-slot="source-import-create-connection-name"]').type(connection.name);
      cy.get('[data-slot="source-import-create-connection-database"]').type(connection.database);
      cy.get('[data-slot="source-import-create-connection-credential-ref"]').type(
        'postgres:local-warehouse'
      );
      cy.contains('button', 'Create connection').click();
      cy.get(connectionSelect).should('have.value', connection.id);
      cy.get('[role="dialog"]').should('not.exist');
      const name = editWarehouseConnection();
      cy.location('pathname').should('eq', path);
      cy.get(connectionSelect).should('have.value', connection.id);
      cy.get(`${connectionSelect} option:selected`).should('contain.text', name);
      assertEditorContains(sql);
      cy.get(runQueryButton).click();
      assertReturnedRows();
    });
  }

  it('clears the Canvas SQL buffer and rows when the active environment changes', () => {
    const sql = 'SELECT 7 AS order_id';
    visitWorksheet('/canvas');
    waitForE2eApiCall(draftPath, 'GET');
    revealOperationalDrawer();
    canvasSqlDrawerTab('sql').click();
    cy.get(connectionSelect).select(connection.id);
    typeSql(sql);
    cy.get(runQueryButton).click();
    assertReturnedRows();

    cy.get('[data-slot="shell-workspace-scope-trigger"]').click();
    cy.get('[data-slot="shell-workspace-scope-selector"]').within(() => {
      cy.get('select[name="environmentId"]').select('qa');
      cy.get('button[type="submit"]').click();
    });
    cy.get('[data-slot="shell-workspace-breadcrumb"]')
      .find('[aria-current="location"]')
      .should('have.text', 'qa');
    revealOperationalDrawer();
    canvasSqlDrawerTab('sql').click();
    cy.get('[data-slot="sql-worksheet-results"] table').should('not.exist');
    cy.get(`${editor} .view-lines`).should('not.contain.text', sql);
    cy.get(connectionSelect).should('have.value', '');
  });

  it('opens the original SQL activity without a selected Model and runs a dragged object in the same editor', () => {
    visitWorksheet('/canvas');
    waitForE2eApiCall(draftPath, 'GET');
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
    cy.get(runQueryButton).should('be.disabled');
    cy.get(connectionSelect).focus().select(connection.id);
    cy.get(connectionSelect).should('be.focused');
    cy.get('[data-slot="sql-worksheet-connection"]').should('have.attr', 'data-missing', 'false');
    typeSql('/* History note */ SELECT * FROM ');
    const object = `[data-object-id="${buildRelationalSourceObjectId(locator)}"]`;
    openExplorerPanel('connections');
    const raw = 'button[aria-expanded]';
    cy.contains(raw, /^raw\s*\d+$/)
      .click()
      .should('have.attr', 'aria-expanded', 'true');
    cy.get(object).should('be.visible');
    cy.contains(raw, /^raw\s*\d+$/)
      .click()
      .should('have.attr', 'aria-expanded', 'false');
    cy.get(object).should('not.exist');
    cy.contains(raw, /^raw\s*\d+$/).click();
    dragReference(object);
    cy.get(`${editor} .view-lines`).should('contain.text', '"raw"."orders"');
    cy.get(runQueryButton).click();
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
      expect(getE2eApiCalls(draftPath, 'PUT')).to.have.length(0);
    });
  });

  it('drags an authorized Model SQL projection and requires a neutral explicit conversion destination', () => {
    visitWorksheet();
    cy.get(connectionSelect).select(connection.id);
    typeSql('SELECT * FROM ');
    dragReference(nativeModelRow);
    waitForE2eApiCall(
      '/workspace/graph/canvases/main-canvas/transforms/dvt-transform-1/sql',
      'GET'
    );
    assertEditorContains('SELECT order_id, total FROM raw.orders');
    assertEditorContains('model_');
    cy.get('button[aria-label="Convert to model"]').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[name="worksheet-model-destination"]:checked').should('have.length', 0);
      cy.contains('label', 'Active Flow').find('input').check();
      cy.contains('label', 'Model name').should('be.visible');
      cy.contains('label', 'dbt project file').find('input').check();
      cy.contains(
        '[role="status"]',
        'Choose an editable dbt project. If none are available, import one or request access.'
      ).should('be.visible');
      cy.contains('label:visible', 'Model name').find('input').type('order_totals');
      cy.contains('button', 'Create dbt model').should('be.disabled');
    });
    cy.then(() => {
      expect(getE2eApiCalls(draftPath, 'PUT')).to.have.length(0);
      expect(getE2eApiCalls(executionPath, 'POST')).to.have.length(0);
    });
  });
});

describe('Canvas SQL model references', () => {
  it('uses the selected connection when dropping Canvas and dbt Models into the lower editor', () => {
    const otherConnection = { ...connection, id: 'warehouse-b', name: 'Other warehouse' };
    prepareWorksheet([connection, otherConnection], true);
    const { definition } = stubDbtModelPublication({
      schemaVersion: 'connection-ref.v1',
      provider: connection.type,
      connectionId: connection.id,
    });
    visitWorksheet('/canvas');
    waitForE2eApiCall(draftPath, 'GET');
    revealOperationalDrawer();
    canvasSqlDrawerTab('sql').click();
    cy.get(connectionSelect).select(otherConnection.id);
    dragReference(nativeModelRow);
    cy.get('[data-slot="sql-worksheet-drawer-console"] [role="alert"]').should(
      'contain.text',
      'unavailable for the selected connection'
    );
    cy.get(runQueryButton).should('be.disabled');

    cy.get(connectionSelect).select(connection.id);
    dragReference(nativeModelRow);
    assertEditorContains('SELECT * FROM (');
    assertEditorContains('SELECT order_id, total FROM raw.orders');
    cy.get(connectionSelect).select(otherConnection.id);
    cy.get(runQueryButton).should('be.disabled');
    cy.get(connectionSelect).select(connection.id);
    cy.get(runQueryButton).click();
    assertReturnedRows();

    canvasSqlDrawerTab('sql').click();
    replaceNativeEditorText(editor, 'SELECT * FROM ');
    waitForE2eApiCall('/workspace/dbt/graph', 'GET');
    dragReference(`[data-element-id="${definition.id}"]`);
    waitForE2eApiCall('/workspace/dbt/analysis/selected-model', 'GET');
    assertEditorContains('SELECT client_id FROM raw.client');
    cy.get(runQueryButton).click();
    assertReturnedRows();
    cy.then(() => {
      expect(getE2eApiCalls(draftPath, 'PUT')).to.have.length(0);
      const executions = getE2eApiCalls(executionPath, 'POST');
      expect(executions).to.have.length(2);
      expect(ExecuteWorkspaceSqlRequestSchema.parse(executions[1]!.body).sql).to.contain(
        'SELECT client_id FROM raw.client'
      );
    });
  });
});
