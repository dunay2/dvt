/** Inspect painted document changes, including frames that a final visibility assertion misses. */
import { normalizeProjectCanvasDraft } from '../../src/app/views/canvas/canvasProjectCanvasLifecycle';

import { stubE2eJsonApi } from './e2eApiStub';
import { visitWorkbenchCanvas } from './relationalWorkbench/navigation';
import { stubWorkbenchScenario } from './relationalWorkbench/scenario';
import { visitWithE2eWorkspaceSession } from './workspaceSession';

const tab = '[data-slot="canvas-workspace-tab"]';
const card = '.react-flow__node';

function twoDocuments(): void {
  const draft = stubWorkbenchScenario('generated', { includeLooseNode: true });
  stubE2eJsonApi('GET', '/workspace/files', []);
  const empty = draft.nodes.find((node) => node.id === 'orphan-transform-1');
  if (!empty) throw new Error('Missing second document model');
  const model = { ...empty, id: 'alternate-model', name: 'Alternate' };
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
}

function frameSignature(window: Window, target: string): string {
  const node = window.document.querySelector<HTMLElement>(target);
  const graph = node?.closest<HTMLElement>('.react-flow__viewport');
  if (!node || !graph) return 'missing destination';
  return [
    window.getComputedStyle(node).visibility,
    graph.style.transform,
    node.querySelector('[data-slot="graph-node-card-header-rail"]')?.getBoundingClientRect().width,
    graph.querySelectorAll(card).length,
    graph.querySelectorAll('.react-flow__edge-path').length,
  ].join(' ');
}

function sampleFrames(window: Window, selected: () => boolean, target: string): () => void {
  const frames = new Set<string>();
  const record = (): void => {
    if (selected()) frames.add(frameSignature(window, target));
    handle = window.requestAnimationFrame(record);
  };
  let handle = window.requestAnimationFrame(record);
  return () => {
    window.cancelAnimationFrame(handle);
    expect(
      [...frames],
      'first paint through settled layout ' + JSON.stringify([...frames])
    ).to.have.length(1);
    expect([...frames][0]).to.match(/^visible /);
  };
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

export function registerCanvasDocumentFrames(): void {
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
