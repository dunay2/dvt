/** Inspect painted document changes, including frames that a final visibility assertion misses. */
import { parseWorkspaceGraphDraftSaveRequest } from '@dvt/contracts';

import { normalizeProjectCanvasDraft } from '../../src/app/views/canvas/canvasProjectCanvasLifecycle';

import { sampleFrames } from './canvasFrameSampler';
import { getE2eApiCalls, stubE2eJsonApi } from './e2eApiStub';
import {
  expectWorkbenchCardInFrame,
  openWorkbenchModel,
  visitWorkbenchCanvas,
} from './relationalWorkbench/navigation';
import { stubWorkbenchScenario } from './relationalWorkbench/scenario';
import { E2E_WORKSPACE_SESSION, visitWithE2eWorkspaceSession } from './workspaceSession';

const tab = '[data-slot="canvas-workspace-tab"]';
const card = '.react-flow__node';

export function twoDocuments(modelName = 'Alternate'): string {
  const draft = stubWorkbenchScenario('generated', { includeLooseNode: true });
  stubE2eJsonApi('GET', '/workspace/files', []);
  stubE2eJsonApi('POST', '/runs/start', {}, { statusCode: 409 });
  stubE2eJsonApi('POST', '/plans/preview', {}, { statusCode: 409 });
  const empty = draft.nodes.find((node) => node.id === 'orphan-transform-1');
  if (!empty) throw new Error('Missing second document model');
  const model = { ...empty, id: 'alternate-model', name: modelName };
  const other = {
    canvas: { ...draft.canvas, id: 'alternate-flow', title: 'Alternate flow' },
    nodeIds: [model.id],
    nodePositions: { [model.id]: { x: 1400, y: 500 } },
    nodes: [model],
    edges: [],
  };
  Object.assign(
    draft,
    normalizeProjectCanvasDraft({
      ...draft,
      nodes: [...draft.nodes, model],
      canvases: [...(draft.canvases ?? []), other],
    })
  );
  return draft.canvas.id!;
}

function verifyActivation(destination: string, model: string, state = 'aria-selected'): void {
  const target = card + '[data-id="' + model + '"]';
  cy.get(destination).then(($tab) => {
    const button = $tab[0]!;
    const window = button.ownerDocument.defaultView!;
    const verify = sampleFrames(window, () => button.getAttribute(state) === 'true', target);
    cy.wrap($tab).click().should('have.attr', state, 'true');
    cy.get(target)
      .should('be.visible')
      .should(($card) => {
        const viewport = $card.closest('.react-flow')[0]!.getBoundingClientRect();
        const box = $card[0]!.getBoundingClientRect();
        expect(box.right).to.be.lessThan(viewport.right);
        expect(box.left).to.be.greaterThan(viewport.left);
      });
    cy.then(
      () => new Cypress.Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
    );
    cy.then(verify);
  });
}

function inspectFlowModel(id: string): void {
  cy.get(`[data-slot="canvas-explorer-panel"]:visible [data-element-id="${id}"]`)
    .click()
    .should('have.attr', 'aria-pressed', 'true');
}

function checkRenderedModel(id: string): void {
  expectWorkbenchCardInFrame(id);
  cy.get(card + '[data-id="' + id + '"]').should(($card) => {
    const node = $card[0]!;
    const graph = node.closest('.react-flow')!.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    expect(box.left, 'card left').to.be.at.least(graph.left);
    expect(box.top, 'card top').to.be.at.least(graph.top);
    expect(box.right, 'card right').to.be.at.most(graph.right);
    expect(box.bottom, 'card bottom').to.be.at.most(graph.bottom);
    const hit = node.ownerDocument.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    expect(node.contains(hit), 'card receives a real pointer').to.equal(true);
  });
}

function trackEmptyGraphWarnings(): string[] {
  const warnings: string[] = [];
  cy.on('window:before:load', (win) => {
    const warn = win.console.warn.bind(win.console);
    win.console.warn = (...args: unknown[]) => {
      const message = args.join(' ');
      if (/error#004|parent container needs a width/i.test(message)) warnings.push(message);
      warn(...args);
    };
  });
  return warnings;
}

function assertEditorColumn(): void {
  cy.get('[data-slot="workbench-document-strip"]').should(($strip) => {
    const node = $strip[0]!;
    const bar = node.getBoundingClientRect();
    const explorer = node.ownerDocument
      .querySelector('[data-slot="comparison-explorer"]')!
      .getBoundingClientRect();
    const area = node.ownerDocument
      .querySelector('[data-document="canvas"]')!
      .getBoundingClientRect();
    expect(bar.left, 'Explorer is beside the tabs').to.be.closeTo(explorer.right, 3);
    expect(bar.left, 'Tabs start with the graph').to.be.closeTo(area.left, 1);
    expect(bar.top, 'Explorer and strip share a top edge').to.be.closeTo(explorer.top, 1);
    expect(bar.bottom, 'Tabs sit immediately above the graph').to.be.closeTo(area.top, 1);
  });
}

function visitWorksheetLink(canvasId: string, model: string, label: string, writes: number): void {
  const {
    tenantId: tenant,
    projectId: project,
    environmentId: environment,
  } = E2E_WORKSPACE_SESSION;
  const search =
    '?' +
    new URLSearchParams({ fromWorksheet: '1', model, canvasId, tenant, project, environment });
  visitWithE2eWorkspaceSession('/canvas' + search);
  cy.contains('[data-slot="canvas-model-main-tab"]', label).should(
    'have.attr',
    'aria-selected',
    'true'
  );
  cy.get('[data-slot="project-flow"][data-flow-id="' + canvasId + '"]:visible').should(
    'have.attr',
    'aria-current',
    'page'
  );
  cy.location('search').should('equal', search);
  cy.then(() => {
    const changes = getE2eApiCalls('/workspace/graph/draft', 'PUT');
    expect(changes).to.have.length(writes);
    const prior = parseWorkspaceGraphDraftSaveRequest(changes[0]!.body).draft.canvases?.find(
      (doc) => doc.canvas.id !== 'alternate-flow'
    );
    expect(prior?.nodeIds).to.include.members([
      'orphan-transform-1',
      'dvt-transform-1',
      'source-1',
    ]);
    expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
    expect(getE2eApiCalls('/plans/preview', 'POST')).to.have.length(0);
  });
}

export function registerCanvasDocumentFrames(): void {
  it('lists project Flows before the first Canvas mount from SQL, then opens the requested Flow', () => {
    twoDocuments('Sales');
    visitWithE2eWorkspaceSession('/sql');
    const flow = '[data-slot="project-flow"][data-flow-id="alternate-flow"]:visible';
    cy.get(flow).should('be.enabled').click();
    cy.location('pathname').should('equal', '/canvas');
    cy.get('[data-slot="shell-active-canvas-identity"][data-canvas-id="alternate-flow"]').should(
      'be.visible'
    );
    cy.get(flow).should('have.attr', 'aria-current', 'page');
    checkRenderedModel('alternate-model');
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(1));
  });
  it('opens the exact saved worksheet model in either Flow without executing or resaving on reload', () => {
    const first = twoDocuments();
    visitWorksheetLink('alternate-flow', 'alternate-model', 'Alternate', 1);
    visitWorksheetLink('alternate-flow', 'alternate-model', 'Alternate', 1);
    visitWorksheetLink(first, 'dvt-transform-1', 'Transform 1', 2);
    visitWorksheetLink(first, 'dvt-transform-1', 'Transform 1', 2);
  });
  it('reopens a closed Flow from the project tree under one retained strip', () => {
    cy.viewport(1360, 900);
    twoDocuments('Sales');
    visitWorkbenchCanvas('es');
    const strip = '[data-slot="workbench-document-strip"]';
    const tree = '[data-slot="canvas-explorer-panel"]:visible';
    const flow = tree + ' [data-slot="project-flow"][data-flow-id="alternate-flow"]';
    cy.get('[data-slot="shell-top-bar"]').find(strip).should('not.exist');
    assertEditorColumn();
    cy.get(tree).find('[data-slot="project-flow"]').should('have.length', 2);
    cy.get(strip + ' [data-slot="canvas-canvas-tab-close"]')
      .last()
      .click();
    cy.contains(tab, 'Alternate flow').should('not.exist');
    cy.get('[data-slot="canvas-explorer-catalogue-search"]:visible').type('alternate   flow');
    cy.contains('No hay coincidencias.').should('not.exist');
    cy.get(tree).find('[data-slot="project-flow"]').should('have.length', 1);
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
    cy.get(flow).click();
    cy.get(flow).should('have.attr', 'aria-current', 'page');
    cy.contains(tab, 'Alternate flow').should('have.attr', 'aria-selected', 'true');
    checkRenderedModel('alternate-model');
    cy.then(() => {
      const writes = getE2eApiCalls('/workspace/graph/draft', 'PUT');
      expect(writes).to.have.length(1);
      expect(parseWorkspaceGraphDraftSaveRequest(writes[0]!.body).draft.canvases).to.have.length(2);
    });
  });

  it('finds the visible card title without losing a shared filter or changing the plan', () => {
    cy.viewport(1360, 935);
    twoDocuments('qa_lider_1412_1344');
    visitWorkbenchCanvas('es');
    const search = '[data-slot="canvas-explorer-catalogue-search"]:visible';
    const clear = '[data-slot="canvas-explorer-clear-filter"]';
    const draftWrites = (): ReturnType<typeof getE2eApiCalls> =>
      getE2eApiCalls('/workspace/graph/draft', 'PUT');
    cy.get(search).type('Qa Top5 1312');
    cy.then(() => expect(draftWrites(), 'filtering').to.have.length(0));
    cy.contains(tab, 'Alternate flow').click();
    cy.get(search).should('have.value', 'Qa Top5 1312');
    cy.contains('No hay coincidencias.').should('be.visible');
    // The tab command persists the active document. Only that command may write.
    cy.wrap(null).should(() => {
      const writes = draftWrites();
      expect(writes, 'switching Flow').to.have.length(1);
      expect(parseWorkspaceGraphDraftSaveRequest(writes[0]!.body).draft.activeCanvasId).to.equal(
        'alternate-flow'
      );
    });
    cy.get(clear).should('be.visible').click();
    cy.get(search).should('be.focused').and('have.value', '');
    cy.get(card + '[data-id="alternate-model"]').should('contain.text', 'Qa Lider 1412 1344');
    cy.get(search).type('Qa Lider 1412 1344');
    inspectFlowModel('alternate-model');
    checkRenderedModel('alternate-model');
    cy.get('[data-slot="canvas-node-workbench-panel"] h2').should(
      'contain.text',
      'qa_lider_1412_1344'
    );
    cy.then(() => expect(draftWrites(), 'clearing, filtering and inspecting').to.have.length(1));
  });

  it('reveals the inspected card across comparison and restores manual framing without selecting a plan', () => {
    const warnings = trackEmptyGraphWarnings();
    const split = '[data-slot="workbench-compare"]';
    const model = 'orphan-transform-1';
    const graph = '[data-testid="canvas-viewport"] .react-flow__viewport';
    cy.viewport(1360, 935);
    stubWorkbenchScenario('generated', {
      includeLooseNode: true,
      allowSql: true,
      allowPreview: true,
    });
    visitWorkbenchCanvas();
    cy.get(card + '[data-id="' + model + '"]').should('be.visible');
    // A real user zoom is deliberately different from the first automatic fit.
    cy.get('.react-flow__controls-zoomout').click();
    inspectFlowModel(model);
    checkRenderedModel(model);
    cy.get(graph)
      .invoke('css', 'transform')
      .then((before) => {
        cy.get(split).click().should('have.attr', 'aria-pressed', 'true');
        assertEditorColumn();
        checkRenderedModel(model);
        cy.get('[data-slot="sql-worksheet-editor"] .monaco-editor').should('be.visible');
        cy.get(split).click().should('have.attr', 'aria-pressed', 'false');
        cy.get(graph).should('have.css', 'transform', before);
      });
    cy.get(split).click();
    for (const id of ['dvt-transform-1', model]) {
      inspectFlowModel(id);
      checkRenderedModel(id);
    }
    cy.viewport(1024, 768);
    assertEditorColumn();
    checkRenderedModel(model);
    cy.get('.react-flow__controls-zoomin').click();
    inspectFlowModel(model);
    checkRenderedModel(model);
    cy.viewport(1440, 900);
    checkRenderedModel(model);
    cy.get('[data-slot="canvas-preview-output-choices"]').should('contain.text', 'Sink 1');
    cy.contains('[role="tab"]', 'SQL editor').click();
    cy.get(split).click();
    cy.get('[data-document="canvas"]').should('not.be.visible');
    cy.get(tab).first().click();
    checkRenderedModel(model);
    cy.then(() => expect(warnings, 'visible React Flow roots always have size').to.deep.equal([]));
  });

  it('keeps project context anchored when route actions arrive and fits narrower headers', () => {
    cy.viewport(1440, 850);
    twoDocuments();
    stubE2eJsonApi('GET', '/runs', {
      items: [{ runId: 'run_model', status: 'COMPLETED', environmentId: 'e2e-env' }],
    });
    visitWithE2eWorkspaceSession('/runs');
    cy.get('[data-slot="run-operational-table"] a[href="/runs/run_model"]').should('be.visible');
    const project = '[data-slot="shell-workspace-breadcrumb"]';
    cy.get(project).then(($scope) => {
      const initial = $scope[0]!.getBoundingClientRect();
      cy.get('#shell-canvas-navigation').click();
      cy.get('[data-slot="shell-preview-command"]').should('be.visible');
      cy.get(project).should(($current) => {
        const rect = $current[0]!.getBoundingClientRect();
        expect(rect.x, 'project horizontal anchor').to.equal(initial.x);
        expect(rect.y, 'project vertical anchor').to.equal(initial.y);
      });
    });
    for (const width of [1024, 768, 640, 390]) {
      cy.viewport(width, 720);
      cy.get('[data-slot="shell-top-bar"]').should(($bar) => {
        expect($bar[0]!.scrollWidth, 'toolbar inside viewport').to.be.at.most(width);
      });
      cy.get(project).should('be.visible');
      cy.get(tab + '[aria-selected="true"]').should('be.visible');
      cy.get('[data-slot="shell-preview-command"]').should('be.visible');
      cy.get('[data-slot="shell-menu-trigger"]').should('be.visible');
    }
  });

  it('keeps Spanish model inspection and lineage in their own panes without querying rows', () => {
    const model = 'join-transform';
    const split = '[data-slot="workbench-compare"]';
    const dock = '[data-slot="canvas-model-inspector-dock"]';
    const inputs = '[data-slot="canvas-relational-tree-source"]';
    const picture = { capture: 'viewport', overwrite: true } as const;
    cy.viewport(1200, 600);
    stubWorkbenchScenario('saved-join', { allowSql: true, allowPreview: true });
    visitWorkbenchCanvas('es');
    inspectFlowModel(model);
    checkRenderedModel(model);
    cy.get('[data-slot="canvas-node-workbench-tab-code"]').should('contain.text', 'Código').click();
    cy.get('[data-slot="canvas-node-workbench-panel"]').should('be.visible');
    cy.get('[data-slot="canvas-node-workbench-tab-code"]').should(
      'have.attr',
      'aria-selected',
      'true'
    );
    cy.get('[data-slot="canvas-node-workbench-close"]').click();
    cy.get('[data-slot="canvas-node-workbench-panel"]').should('not.exist');
    cy.get(split).click().should('have.attr', 'aria-pressed', 'true');
    cy.get('[data-slot="sql-worksheet-editor"] .monaco-editor').should('be.visible');
    assertEditorColumn();
    checkRenderedModel(model);
    cy.screenshot('guia-comparar', picture);
    cy.get(split).click().should('have.attr', 'aria-pressed', 'false');
    checkRenderedModel(model);
    openWorkbenchModel(model);
    cy.get('[data-slot="comparison-explorer"]').find(inputs).should('not.exist');
    cy.get(dock).find(inputs).should('have.length', 2);
    cy.get(dock + ' [data-slot="canvas-operation-output-tab"]').click();
    cy.get(dock + ' [data-slot="model-lineage-field"]').select(1);
    cy.get(dock + ' [data-slot="model-lineage-follow"]').should('be.visible');
    cy.get('[data-lineage-active="true"][data-operator="read"]').should('be.visible');
    cy.screenshot('guia-linaje', picture);
    cy.then(() => {
      expect(getE2eApiCalls(/\/data-sample$/, 'GET')).to.have.length(0);
      expect(getE2eApiCalls('/workspace/sql/executions', 'POST')).to.have.length(0);
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
    });
  });

  it('fits Flow on the first frame of comparison before measuring the narrower cards', () => {
    cy.viewport(1280, 800);
    stubWorkbenchScenario('generated', { includeLooseNode: true, allowSql: true });
    visitWorkbenchCanvas();
    const model = 'orphan-transform-1';
    cy.get(card + '[data-id="' + model + '"]').should('be.visible');
    verifyActivation('[data-slot="workbench-compare"]', model, 'aria-pressed');
  });

  it('switches Flow documents without blank cards or intermediate camera positions', () => {
    twoDocuments();
    const first = card + '[data-id="orphan-transform-1"]';
    let verifyFirst: () => void;
    cy.once('window:before:load', (window) => {
      verifyFirst = sampleFrames(
        window,
        () => !!window.document.querySelector('[data-testid="canvas-viewport"] .react-flow'),
        first
      );
    });
    visitWorkbenchCanvas();
    cy.get(first).should('be.visible');
    cy.window().then(
      (window) =>
        new Cypress.Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
    );
    cy.then(() => verifyFirst());
    cy.get(card + ':visible').should('have.length.greaterThan', 0);
    cy.get(tab + '[aria-selected="true"]').as('originalDocument', { type: 'static' });
    cy.contains(tab, 'Alternate flow').as('otherDocument');
    for (let round = 0; round < 3; round++) {
      verifyActivation('@otherDocument', 'alternate-model');
      verifyActivation('@originalDocument', 'orphan-transform-1');
    }
  });
}
