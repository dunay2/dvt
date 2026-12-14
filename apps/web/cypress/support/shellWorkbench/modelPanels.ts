/** The explorer, inspector and drawer must yield their space back to the same Model. */
import { revealOperationalDrawer } from '../canvasExecutionSelection';
import { openWorkbenchModel } from '../relationalWorkbench/navigation';

const graph = '[data-slot="canvas-relational-tree-viewport"]:visible';
const explorer = '[data-slot="canvas-explorer-panel"]:visible';
const inspector = '[data-slot="canvas-relational-tree-inline-editor"]:visible';
const drawer = '[data-slot="bottom-operational-drawer"]:visible';
const join = '[data-slot="canvas-relational-tree-node"][data-operator="join"]:visible';

function bounds(doc: Document, selector: string): DOMRect {
  return Cypress.$(selector, doc)[0]!.getBoundingClientRect();
}

function checkLayout(doc: Document): void {
  const view = bounds(doc, graph);
  const left = bounds(doc, explorer);
  const right = bounds(doc, inspector);
  const foot = bounds(doc, drawer);
  expect(left.right, 'explorer limit').to.be.at.most(view.left + 1);
  expect(view.right, 'inspector limit').to.be.at.most(right.left + 1);
  expect(Math.max(view.bottom, left.bottom, right.bottom), 'drawer limit').to.be.at.most(
    foot.top + 1
  );
  expect(right.right, 'inspector edge').to.be.at.most(doc.documentElement.clientWidth + 1);
  expect(foot.bottom, 'drawer edge').to.be.at.most(doc.documentElement.clientHeight + 1);
}

export function assertModelPanels(): void {
  openWorkbenchModel();
  cy.get(join).click();
  cy.get(inspector).should('be.visible');
  revealOperationalDrawer();
  cy.get(drawer).should('be.visible');
  cy.document().should(checkLayout);
  cy.get(graph).then(($graph) => {
    const before = $graph[0]!.getBoundingClientRect();
    cy.get('[data-slot="bottom-operational-drawer-close"]:visible').click();
    cy.get(drawer).should('not.exist');
    cy.get('[data-slot="canvas-relational-collapse"]:visible').click();
    cy.get(inspector).should('not.exist');
    cy.get(explorer).find('button[aria-label="Plegar explorador"]').click();
    cy.get(explorer).should('not.exist');
    cy.get(graph).should(($expanded) => {
      const after = $expanded[0]!.getBoundingClientRect();
      expect(after.width, 'reclaimed width').to.be.greaterThan(before.width);
      expect(after.height, 'reclaimed height').to.be.greaterThan(before.height);
    });
  });
  cy.get(join).click();
  cy.get(inspector).should('be.visible');
  cy.get('[data-slot="canvas-model-main-tab"]').should('have.attr', 'aria-selected', 'true');
}
