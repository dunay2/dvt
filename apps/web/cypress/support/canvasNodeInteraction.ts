/** Resolve a visible node and open its context menu through the native Canvas. */
export function getVisibleCanvasNode(nodeName: string): Cypress.Chainable<JQuery<HTMLElement>> {
  return cy
    .get('.react-flow__node', { timeout: 20_000 })
    .should(($nodes) => {
      expect(
        filterVisibleCanvasNodes($nodes, nodeName).length,
        `visible node ${nodeName}`
      ).to.be.greaterThan(0);
    })
    .then(($nodes) => cy.wrap(filterVisibleCanvasNodes($nodes, nodeName).first()));
}

export function openCanvasNodeOperations(nodeName: string): void {
  cy.get('.react-flow__controls-fitview').click();
  getVisibleCanvasNode(nodeName)
    .find('[data-slot="canvas-node-shell"]')
    .should('be.visible')
    .focus()
    .should('be.focused')
    .find('[data-slot="graph-node-card-title"], [data-slot="graph-node-source-identity-trigger"]')
    .should('be.visible')
    .rightclick('center');
  cy.get('[data-slot="canvas-node-context-menu"]').should('be.visible');
}

function filterVisibleCanvasNodes(
  $nodes: JQuery<HTMLElement>,
  nodeIdentity: string
): JQuery<HTMLElement> {
  const identity = nodeIdentity.toLocaleLowerCase();
  return $nodes.filter((_, node) => matchesNodeIdentity(node, identity) && isVisibleNode(node));
}

function matchesNodeIdentity(node: HTMLElement, identity: string): boolean {
  const label = node.querySelector('[data-slot="canvas-node-shell"]')?.getAttribute('aria-label');
  return [node.dataset.id, label].some((value) => value?.toLocaleLowerCase() === identity);
}

function isVisibleNode(node: HTMLElement): boolean {
  const { width, height } = node.getBoundingClientRect();
  const { visibility, display, opacity } = getComputedStyle(node);
  return (
    width > 0 && height > 0 && visibility !== 'hidden' && display !== 'none' && opacity !== '0'
  );
}
