/** Inspect painted document changes, including frames that a final visibility assertion misses. */
import { normalizeProjectCanvasDraft } from '../../src/app/views/canvas/canvasProjectCanvasLifecycle';

import { stubE2eJsonApi } from './e2eApiStub';
import { visitWorkbenchCanvas } from './relationalWorkbench/navigation';
import { stubWorkbenchScenario } from './relationalWorkbench/scenario';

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
    graph.querySelectorAll(card).length,
    graph.querySelectorAll('.react-flow__edge-path').length,
  ].join(' ');
}

function sampleFrames(window: Window, destination: HTMLElement, target: string): () => void {
  const frames = new Set<string>();
  const record = (): void => {
    if (destination.getAttribute('aria-selected') === 'true')
      frames.add(frameSignature(window, target));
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

function switchDocument(destination: string, model: string): void {
  const target = card + '[data-id="' + model + '"]';
  cy.get(destination).then(($tab) => {
    const button = $tab[0]!;
    const window = button.ownerDocument.defaultView!;
    const verify = sampleFrames(window, button, target);
    cy.wrap($tab).click().should('have.attr', 'aria-selected', 'true');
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
  it('switches Flow documents without blank cards or intermediate camera positions', () => {
    twoDocuments();
    visitWorkbenchCanvas();
    cy.get(card + ':visible').should('have.length.greaterThan', 0);
    cy.get(tab + '[aria-selected="true"]').as('originalDocument', { type: 'static' });
    cy.contains(tab, 'Alternate flow').as('otherDocument');
    for (let round = 0; round < 3; round++) {
      switchDocument('@otherDocument', 'alternate-model');
      switchDocument('@originalDocument', 'orphan-transform-1');
    }
  });
}
