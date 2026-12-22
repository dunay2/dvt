/** Closing a tab hides it. Removing its project document requires explicit consent and a saved successor. */
import { parseWorkspaceGraphDraftSaveRequest } from '@dvt/contracts';

import { twoDocuments } from './canvasDocumentFrames';
import { getE2eApiCalls, installE2eApiFetchStub, waitForE2eApiCall } from './e2eApiStub';
import { visitWorkbenchCanvas } from './relationalWorkbench/navigation';

const flow = '[data-slot="project-flow"]:visible';
const remove = '[data-slot="delete-flow"]:visible';
const alternate = '[data-flow-id="alternate-flow"]';
const alert = '[role="alertdialog"]';

function assertSurvivor(id: string): void {
  cy.get(flow).should('have.length', 1).and('have.attr', 'data-flow-id', id);
  cy.get(remove)
    .should('be.disabled')
    .and('have.attr', 'title', 'El proyecto debe conservar al menos un Flow.');
  cy.contains('[data-slot="canvas-workspace-tab"]', 'Alternate flow').should('not.exist');
  cy.get('.react-flow__node[data-id="dvt-transform-1"]').should('be.visible');
}

function checkWrites(id: string): void {
  cy.then(() => {
    const changes = getE2eApiCalls('/workspace/graph/draft', 'PUT');
    expect(changes).to.have.length(2);
    const before = parseWorkspaceGraphDraftSaveRequest(changes[0]!.body);
    const after = parseWorkspaceGraphDraftSaveRequest(changes[1]!.body);
    const original = before.draft.canvases?.find((w) => w.canvas.id === id);
    expect(before.draft.activeCanvasId).to.equal('alternate-flow');
    expect(after.expectedRevision).to.equal('rev-e2e-graph-ready-1');
    expect(after.draft).to.deep.equal({ ...original, activeCanvasId: id, canvases: [original] });
    expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
    expect(getE2eApiCalls('/plans/preview', 'POST')).to.have.length(0);
  });
}

function confirmPendingDeletion(): void {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  cy.window().then((win) => {
    const send = win.fetch.bind(win);
    win.fetch = async (...args) => {
      const response = await send(...args);
      const input = args[0];
      const url = typeof input === 'string' ? input : 'url' in input ? input.url : input.href;
      if (args[1]?.method === 'PUT' && url.includes('/workspace/graph/draft')) await wait;
      return response;
    };
  });
  cy.get('[data-slot="confirm-deletion"]').click();
  cy.wrap(null).should(() =>
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(2)
  );
  cy.get(alert).should('be.visible').and('contain', 'Eliminando');
  cy.get('[data-slot="cancel-deletion"]').should('be.disabled');
  cy.get('[data-slot="confirm-deletion"]').should('be.disabled');
  cy.press(Cypress.Keyboard.Keys.ESC);
  cy.get(alert).should('be.visible');
  cy.then(() => release());
}

export function registerProjectFlowRemoval(): void {
  it('cancels, removes just the current Flow, then reopens its saved neighbour', () => {
    cy.viewport(1024, 720);
    const id = twoDocuments('Sales');
    visitWorkbenchCanvas('es');
    cy.get(flow + alternate).click();
    cy.get(flow + alternate).should('have.attr', 'aria-current', 'page');
    cy.get(remove).should('be.enabled').click();
    cy.get(alert).should('contain', 'Alternate flow').and('contain', 'Relational tree Workbench');
    cy.get('[data-slot="cancel-deletion"]').should('have.focus').click();
    cy.get(alert).should('not.exist');
    cy.get(flow).should('have.length', 2);
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(1));
    cy.get(remove).click();
    cy.get(alert).should('be.visible').screenshot('project-flow-deletion');
    confirmPendingDeletion();
    assertSurvivor(id);
    checkWrites(id);
    cy.on('window:before:load', installE2eApiFetchStub);
    cy.reload();
    waitForE2eApiCall('/workspace/graph/draft', 'GET');
    cy.get('#app-loading-screen').should('not.exist');
    assertSurvivor(id);
    checkWrites(id);
  });
}
