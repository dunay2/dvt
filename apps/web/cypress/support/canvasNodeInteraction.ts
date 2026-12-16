/** Fit changes zoom first. React Flow measures the resulting card layout on the next paint. */
function fitCanvasCards(): void {
  cy.get('.react-flow__controls-fitview').click();
  cy.window({ log: false }).then(
    (window) =>
      new Cypress.Promise<void>((resolve) => {
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
      })
  );
}

function expandGroupedSource(card: string, instance: string): void {
  cy.get(`${card}, ${instance}`).then(($matches) => {
    if ($matches.is(instance)) {
      cy.get('[data-slot="canvas-card-density"]')
        .should('have.attr', 'aria-pressed', 'true')
        .click();
      cy.get(instance).should('not.exist');
      cy.get(card).should('have.length', 1);
    }
  });
}

/** Fit can cross the automatic density threshold. Reframe the actual individual cards. */
export function revealCanvasSourceCard(sourceId: string): void {
  const id = CSS.escape(sourceId);
  const card = `.react-flow__node[data-id="${id}"]`;
  const instance = `[data-slot="graph-node-grouped-sources"] [data-source-id="${id}"]`;
  expandGroupedSource(card, instance);
  fitCanvasCards();
  cy.get(`${card}, ${instance}`).then(($matches) => {
    if (!$matches.is(instance)) return;
    expandGroupedSource(card, instance);
    fitCanvasCards();
  });
  cy.get(card).should('have.length', 1).and('be.visible');
}

/** Keep individual sources available when later menu gestures fit a narrower pane. */
export function keepCanvasSourceExpanded(sourceId: string): void {
  const instance = `[data-slot="graph-node-grouped-sources"] [data-source-id="${CSS.escape(sourceId)}"]`;
  cy.get<HTMLElement>('.react-flow__viewport')
    .should(($viewport) => {
      expect(new DOMMatrix($viewport[0]!.style.transform).a).to.be.at.most(0.82);
    })
    .then(($viewport) => {
      if (new DOMMatrix($viewport[0]!.style.transform).a >= 0.7) {
        cy.get('.react-flow__controls-zoomout').click();
      }
    });
  cy.get(instance).should('exist');
  revealCanvasSourceCard(sourceId);
}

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
