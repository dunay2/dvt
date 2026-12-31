/** Trace explicit project deletion in the protected draft, across real document reloads. */
import { parseWorkspaceGraphDraftSaveRequest } from '@dvt/contracts';

import { getE2eApiCalls, installE2eApiFetchStub, waitForE2eApiCall } from './e2eApiStub';
import { visitWorkbenchCanvas } from './relationalWorkbench/navigation';
import { stubWorkbenchScenario } from './relationalWorkbench/scenario';
import { openExplorerPanel } from './workbenchExplorer';

const source = 'source-customers';
const model = 'transform-customers';
const dialog = '[role="alertdialog"]';
const remove = (id: string): string =>
  '[data-slot="canvas-explorer-model-row"][data-model-id="' +
  id +
  '"] [data-slot="delete-definition"]';

function assertProject(id: string, remaining: string[], count: number): void {
  cy.wrap(null).should(() => {
    const writes = getE2eApiCalls('/workspace/graph/draft', 'PUT');
    expect(writes).to.have.length(count);
    const { draft } = parseWorkspaceGraphDraftSaveRequest(writes[count - 1]!.body);
    expect(draft.activeCanvasId).to.equal(id);
    expect(draft.nodeIds).to.deep.equal(remaining);
    expect(draft.nodes.map((node) => node.id)).to.deep.equal(remaining);
    expect(Object.keys(draft.nodePositions)).to.deep.equal(remaining);
    expect(draft.edges).to.be.empty;
    expect(draft.canvases?.[0]?.nodes).to.deep.equal(draft.nodes);
    expect(getE2eApiCalls('/runs/start', 'POST')).to.be.empty;
  });
}

function reloadRetainedDraft(): void {
  cy.on('window:before:load', installE2eApiFetchStub);
  cy.reload();
  waitForE2eApiCall('/workspace/graph/draft', 'GET');
  cy.get('#app-loading-screen').should('not.exist');
  cy.get('[data-slot="project-flow"]:visible').should('have.length', 1);
}

export function registerProjectDefinitionRemoval(): void {
  it('protects the producer, removes only the confirmed model and reloads the independent source', () => {
    cy.viewport(1280, 800);
    const draft = stubWorkbenchScenario('projection');
    visitWorkbenchCanvas('es');
    openExplorerPanel('connections');
    cy.get(remove(source))
      .should('be.visible')
      .and('be.disabled')
      .and('have.attr', 'title', 'En uso por «Customer summary».');
    openExplorerPanel('resources');
    cy.get(remove(model)).should('be.visible').click();
    cy.get(dialog)
      .should('contain', 'Customer summary')
      .and('contain', draft.canvas.title)
      .and('contain', '1 conexión');
    cy.get('[data-slot="cancel-deletion"]').should('have.focus').click();
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.be.empty);
    cy.get('.react-flow__node[data-id="' + model + '"]').click();
    cy.get(remove(model)).click();
    cy.get(dialog).should('be.visible').screenshot('project-model-deletion');
    cy.get('[data-slot="confirm-deletion"]').click();
    cy.get(dialog).should('not.exist');
    cy.get(remove(model)).should('not.exist');
    cy.get('.react-flow__node[data-id="' + model + '"]').should('not.exist');
    openExplorerPanel('connections');
    cy.get(remove(source)).should('be.visible').and('be.enabled');
    assertProject(draft.activeCanvasId!, [source], 1);
    reloadRetainedDraft();
    cy.get(remove(model)).should('not.exist');
    openExplorerPanel('connections');
    cy.get(remove(source)).should('be.visible').and('be.enabled').click();
    cy.get(dialog).should('contain', 'customers').and('contain', 'base de datos');
    cy.get('[data-slot="confirm-deletion"]').click();
    cy.get(dialog).should('not.exist');
    assertProject(draft.activeCanvasId!, [], 2);
    reloadRetainedDraft();
    cy.get('[data-slot="delete-definition"]').should('not.exist');
    cy.get('.react-flow__node').should('not.exist');
    assertProject(draft.activeCanvasId!, [], 2);
  });
}
