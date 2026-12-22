/** Exercise explicit view removal in the same project browser used for Flow and model actions. */
import { sha256HexUtf8 } from '@dvt/crypto';

import { getE2eApiCalls, installE2eApiFetchStub, stubE2eApi, stubE2eJsonApi } from './e2eApiStub';
import { visitWorkbenchCanvas } from './relationalWorkbench/navigation';
import { hoverWorkbenchCard } from './relationalWorkbench/pointer';
import { stubWorkbenchScenario } from './relationalWorkbench/scenario';
import { E2E_WORKSPACE_SESSION } from './workspaceSession';

const path = 'views/Ventas Norte.flow.json';
const files = '/workspace/files';
const url = files + '/' + encodeURIComponent(path);
const remove = '[data-slot="delete-flow-view"]';
const open = 'button[aria-label="Versiones Git · Ventas Norte"]';
const model = '.react-flow__node[data-id="transform-customers"]';

function visitView(saveFiles: boolean): void {
  const draft = stubWorkbenchScenario('projection', { allowFiles: true, saveFiles });
  const content = JSON.stringify({
    version: 1,
    scope: E2E_WORKSPACE_SESSION,
    canvasId: draft.activeCanvasId,
    viewport: { x: 0, y: 0, zoom: 1 },
    compact: true,
    files: false,
    positions: [],
    settings: {
      palette: '#000000',
      gridColor: '#101010',
      gridSize: 10,
      gridVisible: true,
      snap: false,
      impact: false,
      columns: false,
    },
  });
  const contentSha256 = sha256HexUtf8(content);
  let present = true;
  stubE2eApi('GET', files, () => ({
    body: present ? [{ kind: 'file', name: 'Ventas Norte.flow.json', path }] : [],
  }));
  stubE2eJsonApi('GET', url, { path, content, contentSha256 });
  stubE2eApi('DELETE', url, (request) => {
    expect(Object.fromEntries(request.url.searchParams)).to.deep.equal(E2E_WORKSPACE_SESSION);
    expect(request.body).to.deep.equal({
      expectedRevision: { kind: 'content_sha256', value: contentSha256 },
    });
    present = false;
    return { body: { kind: 'deleted', path, contentSha256 } };
  });
  visitWorkbenchCanvas('es');
  cy.get(open).should('be.visible');
}

function assertUnchanged(): void {
  cy.get(model).should('be.visible');
  cy.then(() => {
    expect(getE2eApiCalls(url, 'DELETE')).to.have.length(1);
    expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.be.empty;
    expect(getE2eApiCalls('/runs/start', 'POST')).to.be.empty;
  });
}

export function registerProjectViewRemoval(): void {
  it('keeps saved views available to readers without removal controls', () => {
    visitView(false);
    cy.get(remove).should('not.exist');
  });
  it('cancels then removes only the named view from the project and reloads the same Flow', () => {
    cy.viewport(1280, 800);
    visitView(true);
    hoverWorkbenchCard(open);
    cy.get(remove).should('be.visible').click();
    cy.get('[role="alertdialog"]').should('contain', 'Ventas Norte').and('contain', 'Git');
    cy.get('[data-slot="cancel-deletion"]').should('have.focus').click();
    cy.then(() => expect(getE2eApiCalls(url, 'DELETE')).to.be.empty);
    hoverWorkbenchCard(open);
    cy.get(remove).click();
    cy.get('[role="alertdialog"]').should('be.visible').screenshot('project-view-deletion');
    cy.get('[data-slot="confirm-deletion"]').click();
    cy.get('[role="alertdialog"]').should('not.exist');
    cy.get(open).should('not.exist');
    assertUnchanged();
    cy.on('window:before:load', installE2eApiFetchStub);
    cy.reload();
    cy.get('#app-loading-screen').should('not.exist');
    cy.contains('Guarda el encuadre actual del Flow.').should('be.visible');
    cy.get(open).should('not.exist');
    assertUnchanged();
  });
}
