/**
 * Owned concern: observe published fields on the external Model card in displayed order.
 * @baseline GH-3578: card Input/Output views inspect; authoring belongs to the Model editor.
 * @decision Select Output and read its rows rather than retired mutation controls.
 * @consequence Controlled and LIVE consumers share the same read-only observation.
 * @version 1.0.0
 */
const canvasViewport = '[data-testid="canvas-viewport"]';
const zoomIn = '.react-flow__controls-zoomin';
const flowViewport = '.react-flow__viewport';

/** Use the public zoom control until the model's column controls are available. */
export function leaveOverview(remaining = 10): void {
  cy.get(canvasViewport).then(($canvas) => {
    if (!$canvas.is('[data-overview]')) return;

    expect(remaining, 'remaining steps to reveal card details').to.be.greaterThan(0);
    const previous = $canvas.find(flowViewport).attr('style');
    cy.wrap($canvas).find(zoomIn).should('be.visible').click();
    cy.get(canvasViewport)
      .find(flowViewport)
      .should(($viewport) => expect($viewport.attr('style')).not.to.equal(previous));
    leaveOverview(remaining - 1);
  });
}
export function exteriorOutputColumns(nodeId: string): Cypress.Chainable<string[]> {
  const card = `.react-flow__node[data-id="${nodeId}"]`;
  leaveOverview();
  cy.contains(`${card} [role="tab"]`, /^Output \(/)
    .should('be.visible')
    .click();
  cy.get(`${card} [data-slot="graph-node-column-toggle"]`).then(($toggle) => {
    if ($toggle.attr('aria-expanded') !== 'true') cy.wrap($toggle).click();
  });
  return cy
    .get(`${card} [data-slot="graph-node-column-piece"][data-column-name]`)
    .should('have.length.greaterThan', 0)
    .then(($outputs) => [...$outputs].map((output) => output.dataset.columnName!));
}
