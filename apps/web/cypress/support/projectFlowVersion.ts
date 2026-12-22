/** Traverse the real Flow controls with the stateful draft API and an independent Git revision. */
import {
  nativeFlowPath,
  parseWorkspaceGraphDraftSaveRequest,
  type WorkspaceGraphAuthoringCanvasWorkspace,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';

import { getE2eApiCalls, installE2eApiFetchStub, stubE2eApi, stubE2eJsonApi } from './e2eApiStub';
import { visitWorkbenchCanvas } from './relationalWorkbench/navigation';
import { stubWorkbenchScenario } from './relationalWorkbench/scenario';
import { E2E_WORKSPACE_SESSION } from './workspaceSession';

const graph = '/workspace/graph/draft';
const save = '[data-slot="save-flow"]:visible';
const versions = '[data-slot="flow-versions"]:visible';
const dialog = '[data-slot="flow-version-dialog"]';
const review = '[data-slot="flow-revision-preview"]';
const model = '.react-flow__node[data-id="transform-customers"]';
const sha = 'a'.repeat(40);
const message = 'Cierre mensual';

function archived(
  workspace: WorkspaceGraphAuthoringCanvasWorkspace
): WorkspaceGraphAuthoringCanvasWorkspace {
  const layout = {
    viewport: { x: 50, y: 80, zoom: 0.8 },
    compact: true,
    files: false,
    settings: {
      palette: '#111827',
      gridColor: '#233444',
      gridSize: 16,
      gridVisible: true,
      snap: false,
      impact: false,
      columns: false,
    },
  } as const;
  return {
    ...workspace,
    canvas: { ...workspace.canvas, title: 'Cierre revisado', layout },
    nodes: workspace.nodes.map((node) =>
      node.id === 'transform-customers' ? { ...node, name: 'Ventas revisadas' } : node
    ),
    nodePositions: { ...workspace.nodePositions, 'transform-customers': { x: 450, y: 140 } },
  };
}

function visitProject(saveFiles: boolean): string {
  const draft = stubWorkbenchScenario('projection', { allowFiles: true, saveFiles });
  const flow = archived(draft.canvases![0]!);
  const path = nativeFlowPath(flow.canvas.id);
  const endpoint = '/workspace/file-history/' + encodeURIComponent(path);
  const content = JSON.stringify({ version: 1, scope: E2E_WORKSPACE_SESSION, flow });
  stubE2eJsonApi('GET', '/workspace/files', []);
  stubE2eJsonApi('GET', endpoint, [
    {
      commitSha: sha,
      path,
      shortSha: sha.slice(0, 7),
      authorName: 'test',
      authoredAt: '2026-01-01',
      subject: message,
    },
  ]);
  stubE2eJsonApi('GET', endpoint + '/' + sha, { path, commitSha: sha, content });
  stubE2eApi('POST', endpoint, (request) => {
    expect(Object.fromEntries(request.url.searchParams)).to.deep.equal(E2E_WORKSPACE_SESSION);
    expect(request.body).to.deep.equal({
      expectedContentSha256: sha256HexUtf8('rev-e2e-graph-ready-1'),
      message,
    });
    return { body: { kind: 'committed', commitSha: sha } };
  });
  visitWorkbenchCanvas('es');
  cy.get(save).should('have.length', 1).and('be.enabled');
  cy.get(versions).should('have.length', 1);
  cy.contains('Vistas').should('not.exist');
  return endpoint;
}

function inspectRevision(): void {
  cy.get(versions).click();
  cy.contains(dialog + ' button', 'Abrir versión')
    .should('be.enabled')
    .click();
  cy.get(review).should('contain', 'Cierre revisado');
  cy.get(review + ' ' + model)
    .should('be.visible')
    .and('contain', 'Ventas revisadas');
  cy.get(review + ' .react-flow__edge').should('exist');
}

function checkRestored(endpoint: string): void {
  cy.get('[data-slot="project-flow"]:visible').should('contain', 'Cierre revisado');
  cy.get(model).should('be.visible');
  cy.get('[data-testid="canvas-viewport"] .react-flow__viewport').should(
    'have.css',
    'transform',
    'matrix(0.8, 0, 0, 0.8, 50, 80)'
  );
  cy.get('[data-slot="canvas-card-density"]:visible').should('have.attr', 'aria-pressed', 'true');
  cy.then(() => {
    const writes = getE2eApiCalls(graph, 'PUT');
    expect(writes).to.have.length(1);
    const { draft } = parseWorkspaceGraphDraftSaveRequest(writes[0]!.body);
    expect(draft.canvas.layout?.viewport).to.deep.equal({ x: 50, y: 80, zoom: 0.8 });
    expect(draft.nodePositions).to.deep.include({ 'transform-customers': { x: 450, y: 140 } });
    expect(draft.edges).to.have.length.greaterThan(0);
    expect(getE2eApiCalls(endpoint, 'POST')).to.be.empty;
    expect(getE2eApiCalls('/runs/start', 'POST')).to.be.empty;
  });
}

export function registerProjectFlowVersion(): void {
  it('saves the Flow layout and commits the confirmed project revision from a single row', () => {
    cy.viewport(1280, 800);
    const endpoint = visitProject(true);
    cy.get(save).click();
    cy.get(dialog + ' input[type=checkbox]').should('be.checked');
    cy.get(dialog).screenshot('flow-save-commit');
    cy.get(dialog + ' input:not([type=checkbox])').type(message);
    cy.contains(dialog + ' button', 'Guardar Flow').click();
    cy.get(dialog).should('contain', 'Flow guardado en el proyecto y en Git.');
    cy.then(() => {
      const writes = getE2eApiCalls(graph, 'PUT');
      expect(writes).to.have.length(1);
      const { draft } = parseWorkspaceGraphDraftSaveRequest(writes[0]!.body);
      expect(draft.canvas.layout?.viewport.zoom).to.be.greaterThan(0);
      expect(draft.canvases?.[0]?.canvas.layout).to.deep.equal(draft.canvas.layout);
      expect(getE2eApiCalls(endpoint, 'POST')).to.have.length(1);
    });
  });
  it('reviews without mutation and restores just the confirmed graph across a reload', () => {
    cy.viewport(1024, 720);
    const endpoint = visitProject(false);
    cy.get(save).click();
    cy.get(dialog + ' input[type=checkbox]').should('not.exist');
    cy.contains(dialog + ' button', 'Cerrar').click();
    inspectRevision();
    cy.get(dialog).screenshot('flow-git-read-only');
    cy.contains(dialog + ' button', 'Descartar').click();
    cy.get(dialog).should('not.exist');
    cy.get('[data-slot="project-flow"]:visible').should('not.contain', 'Cierre revisado');
    inspectRevision();
    cy.contains(dialog + ' button', 'Sustituir Flow').click();
    cy.then(() => expect(getE2eApiCalls(graph, 'PUT')).to.be.empty);
    cy.contains(dialog + ' button', 'Confirmar sustitución').click();
    cy.get(dialog).should('contain', 'Se ha recuperado el Flow en el proyecto.');
    cy.contains(dialog + ' button', 'Cerrar').click();
    checkRestored(endpoint);
    cy.on('window:before:load', installE2eApiFetchStub);
    cy.reload();
    cy.get('#app-loading-screen').should('not.exist');
    checkRestored(endpoint);
    cy.screenshot('flow-restored', { capture: 'viewport' });
    cy.get(versions).click();
    cy.get(dialog).should('contain', message);
  });
}
