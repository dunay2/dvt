/** @ownedConcern Prove interaction operability on the canonical 1000-node graph in the nightly controlled runtime. */
import { stubStatefulCanvasDraftAuthoring } from '../../support/canvasDraftAuthoring';
import { revealCanvasSourceCard } from '../../support/canvasNodeInteraction';
import {
  openNodeProperties,
  stubRuntimeCapabilities,
  visitReadyCanvas,
} from '../../support/canvasReadyAuthoring';

describe('Canvas large-graph nightly', () => {
  beforeEach(() => {
    stubRuntimeCapabilities();
  });

  it('only lays out the compatibility list of a focused port', () => {
    stubStatefulCanvasDraftAuthoring({});
    visitReadyCanvas();
    const port = '[data-slot="canvas-node-port-handle"][aria-describedby]';
    const hint = '[data-slot="canvas-node-port-compatibility-hint"]';
    cy.get(port).first().next(hint).should('have.css', 'display', 'none');
    cy.get(port).first().focus().next(hint).should('be.visible');
    cy.get(port).first().blur().next(hint).should('have.css', 'display', 'none');
  });

  it(
    'keeps critical Canvas interactions operable on the canonical 1,000-node graph',
    { defaultCommandTimeout: 30_000 },
    () => {
      stubStatefulCanvasDraftAuthoring({ largeGraph: true });

      visitReadyCanvas();

      cy.contains('[data-slot="canvas-workspace-tab"]', 'Large Canvas regression fixture').should(
        'be.visible'
      );
      // Fitting this graph groups each shared source into its two consuming models.
      cy.get('[data-slot="graph-node-grouped-sources"] [data-source-id="large-node-00-00"]').should(
        'have.length',
        2
      );
      revealCanvasSourceCard('large-node-00-00');
      cy.get('.react-flow__node').should('have.length', 1000);
      cy.get('.react-flow__node[data-id="large-node-00-00"]')
        .should('exist')
        .click({ force: true });
      cy.get('.react-flow__node[data-id="large-node-00-00"]').should('have.class', 'selected');
      cy.get('[data-slot="canvas-node-floating-toolbar"]').should('not.exist');

      cy.get('.react-flow__node[data-id="large-node-01-00"]')
        .should('exist')
        .click({ force: true });
      cy.get('.react-flow__node[data-id="large-node-01-00"]').should('have.class', 'selected');
      cy.get('[data-slot="canvas-node-floating-toolbar"]').should('not.exist');

      cy.get('.react-flow__viewport')
        .invoke('attr', 'style')
        .then((initialTransform) => {
          cy.get('.react-flow__controls-zoomin').click({ force: true });
          cy.get('.react-flow__viewport').should(($viewport) => {
            expect($viewport.attr('style')).not.to.equal(initialTransform);
          });
        });

      cy.get('.react-flow__viewport')
        .invoke('attr', 'style')
        .then((zoomedTransform) => {
          cy.window().then((browserWindow) => {
            cy.get('.react-flow__pane')
              .trigger('mousedown', {
                button: 0,
                clientX: 520,
                clientY: 360,
                force: true,
                view: browserWindow,
              })
              .trigger('mousemove', {
                buttons: 1,
                clientX: 620,
                clientY: 420,
                force: true,
                view: browserWindow,
              })
              .trigger('mouseup', {
                button: 0,
                clientX: 620,
                clientY: 420,
                force: true,
                view: browserWindow,
              });
          });
          cy.get('.react-flow__viewport').should(($viewport) => {
            expect($viewport.attr('style')).not.to.equal(zoomedTransform);
          });
        });

      openNodeProperties('large-node-01-00');
      cy.get('[data-slot="canvas-node-workbench-panel"]')
        .should('be.visible')
        .and('contain.text', 'large-node-01-00');
      cy.get('[data-slot="canvas-node-workbench-close"]').click();
      cy.get('[data-slot="canvas-node-workbench-panel"]').should('not.exist');
    }
  );
});
