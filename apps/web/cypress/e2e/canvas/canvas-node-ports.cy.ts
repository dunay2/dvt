/** Project graph ports retain one measurable endpoint across pointer and keyboard gestures. */
import { stubStatefulCanvasDraftAuthoring } from '../../support/canvasDraftAuthoring';
import { assertCanvasEdgeEndpoint } from '../../support/canvasEdgeEndpoint';
import { stubRuntimeCapabilities, visitReadyCanvas } from '../../support/canvasReadyAuthoring';
import { browserPoint, moveBrowserPointer } from '../../support/relationalWorkbench/browserPointer';

const sourceNode = '.react-flow__node[data-id="source-1"]';
const modelNode = '.react-flow__node[data-id="dvt-transform-1"]';
const sourcePort = `${sourceNode} [data-handleid="source"]`;
const modelPort = `${modelNode} [data-handleid="target"]`;
const dependency = '.react-flow__edge[data-id="edge-source-transform"]';

function showSeparatedCards(): void {
  stubRuntimeCapabilities();
  const draft = stubStatefulCanvasDraftAuthoring({
    authoringGenerated: true,
    terminalTransformPreview: true,
  });
  draft.nodePositions['dvt-transform-1'] = { x: 580, y: 170 };
  cy.viewport(1180, 620);
  visitReadyCanvas();
  cy.get(`${dependency} .react-flow__edge-path`).should('exist');
  cy.get('.react-flow__controls-fitview').click();
  cy.get('.react-flow [data-slot="graph-node-card"]').should(($cards) => {
    expect($cards).to.have.length(2);
    const viewport = $cards[0]!.closest('.react-flow')!.getBoundingClientRect();
    for (const card of $cards.toArray()) {
      const rect = card.getBoundingClientRect();
      expect(rect.left).to.be.at.least(viewport.left);
      expect(rect.right).to.be.at.most(viewport.right);
    }
  });
}

function snapshotGraph(name: string): void {
  cy.get('.react-flow').then(([graph]) => {
    const originalScale = browserPoint(graph).scale;
    cy.wrap(graph!).screenshot(name, { overwrite: true });
    // Cypress expands the iframe for capture. Real pointer coordinates require its restored scale.
    cy.get('.react-flow').should(([element]) => {
      expect(browserPoint(element).scale).to.be.closeTo(originalScale, 0.001);
    });
  });
}

function hover(selector: string): void {
  cy.get(selector).then(([element]) => moveBrowserPointer(browserPoint(element)));
}

function glyph(selector: string, visible: boolean): void {
  cy.get(selector).should(([port]) => {
    expect(getComputedStyle(port!, '::before').visibility).to.equal(visible ? 'visible' : 'hidden');
  });
}

function assertGeometry(path: SVGPathElement, cardSelector: string, side: 'left' | 'right'): void {
  const card = path.ownerDocument.querySelector(`${cardSelector} [data-slot="graph-node-card"]`)!;
  assertCanvasEdgeEndpoint(path, card, side, 1);
}

describe('Project Canvas node ports', () => {
  it('anchors both ends on the cards, hides unconnected ports and reconnects by keyboard', () => {
    showSeparatedCards();
    cy.get(`${dependency} .react-flow__edge-path`).should(($path) => {
      const path = $path.get(0) as unknown as SVGPathElement;
      assertGeometry(path, sourceNode, 'right');
      assertGeometry(path, modelNode, 'left');
    });
    glyph(sourcePort, true);
    glyph(modelPort, true);
    snapshotGraph('project-ports-connected');
    cy.get(dependency).rightclick({ force: true });
    cy.get('[data-menu-action="remove-edge"]').click();
    cy.get(dependency).should('not.exist');
    glyph(sourcePort, false);
    glyph(modelPort, false);
    snapshotGraph('project-ports-disconnected');
    hover(modelPort);
    glyph(modelPort, true);
    cy.get(modelPort).should(([port]) => {
      const rect = port!.getBoundingClientRect();
      const hit = port!.ownerDocument.elementFromPoint(
        rect.left - rect.width / 2,
        rect.top + rect.height / 2
      );
      expect(hit, 'the pointer target extends past the measured SVG endpoint').to.equal(port);
    });
    glyph(sourcePort, false);
    snapshotGraph('project-ports-hover');
    hover('.react-flow__controls-fitview');
    glyph(modelPort, false);

    cy.get(sourcePort).focus();
    glyph(sourcePort, true);
    cy.press(Cypress.Keyboard.Keys.ENTER);
    glyph(modelPort, true);
    cy.get(modelPort).focus();
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get(sourcePort).should('have.attr', 'data-connected', 'true');
    cy.get(modelPort).should('have.attr', 'data-connected', 'true');
    cy.get('.react-flow__attribution a')
      .should('be.visible')
      .should(([link]) => {
        const rect = link!.getBoundingClientRect();
        const hit = link!.ownerDocument.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2
        );
        expect(hit, 'the attribution link is reachable alongside the minimap').to.equal(link);
      });
    cy.get('.react-flow__minimap-node').last().click();
    cy.get(modelNode).should('have.class', 'selected');
  });
});
