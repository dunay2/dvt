/** Owned concern: assert actual graph fit, wheel zoom and semantic detail without changing the draft. */
import { revealWorkbenchCard } from './navigation';

export function assertReachableTerminal(viewport: string): void {
  cy.get(viewport).should(($pane) => {
    const surface = $pane[0]!;
    const box = surface.getBoundingClientRect();
    const terminal = surface.querySelector('[data-slot="canvas-relational-tree-output-open"]')!;
    const target = terminal.getBoundingClientRect();
    const line = surface.querySelector('[data-slot="canvas-relational-output-edge-action"]')!;
    const edge = line.getBoundingClientRect();
    expect(Math.max(target.right, edge.right)).to.be.at.most(box.right + 1);
    expect(Math.min(target.left, edge.left)).to.be.at.least(box.left - 1);
    const hit = surface.ownerDocument.elementFromPoint(
      target.left + target.width / 2,
      target.top + target.height / 2
    );
    expect(terminal.contains(hit), 'Output receives pointer events').to.equal(true);
  });
}

export function verifyOutputEdgeEnd(moved: HTMLElement): void {
  const edge = Cypress.$('[data-slot="canvas-relational-output-edge"]')[0];
  if (edge === undefined) throw new Error('Expected the relational Output connection.');
  const coordinates = edge
    .getAttribute('d')!
    .match(/-?[\d.]+/g)!
    .map(Number);
  expect(coordinates.at(-2)).to.be.closeTo(Number.parseFloat(moved.style.left) - 10, 2);
  expect(coordinates.at(-1)).to.be.closeTo(
    Number.parseFloat(moved.style.top) + moved.offsetHeight / 2,
    2
  );
}
/** Coordinates belong to the positioned card, including when its title has separate controls. */
export function readWorkbenchCardPosition(element: Element | undefined): { x: number; y: number } {
  const host = element?.closest<HTMLElement>(
    '[data-slot="canvas-relational-card"], [data-slot="canvas-relational-tree-output"]'
  );
  if (host == null) throw new Error('Expected a positioned relational card or Output.');
  const x = Number.parseFloat(host.style.left);
  const y = Number.parseFloat(host.style.top);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error('Expected finite layout coordinates on the positioned card.');
  }
  return { x, y };
}

export function verifyCompleteTreeFit(viewportSelector: string): void {
  cy.get('[data-slot="canvas-relational-tree-fit"]').click();
  cy.get(viewportSelector).should(($viewport) => {
    const element = $viewport[0];
    if (element === undefined) throw new Error('Expected the relational tree viewport.');
    const viewport = element.getBoundingClientRect();
    const cards = element.querySelectorAll(
      '[data-slot="canvas-relational-tree-node"], [data-slot="canvas-relational-tree-output"]'
    );
    expect(cards.length).to.be.greaterThan(1);
    cards.forEach((card) => {
      const bounds = card.getBoundingClientRect();
      expect(bounds.left, 'node left within viewport').to.be.at.least(viewport.left);
      expect(bounds.right, 'node right within viewport').to.be.at.most(viewport.right);
      expect(bounds.top, 'node top within viewport').to.be.at.least(viewport.top);
      expect(bounds.bottom, 'node bottom within viewport').to.be.at.most(viewport.bottom);
    });
  });
}

export function verifyWheelZoom(viewportSelector: string): void {
  const zoomSelector = '[data-slot="canvas-relational-tree-zoom"]';
  cy.get(zoomSelector)
    .invoke('text')
    .then((initial) => {
      cy.get(viewportSelector).then(($viewport) => {
        const element = $viewport[0];
        if (element === undefined) throw new Error('Expected the relational tree viewport.');
        const bounds = element.getBoundingClientRect();
        cy.wrap($viewport).trigger('wheel', {
          eventConstructor: 'WheelEvent',
          deltaY: -120,
          cancelable: true,
          clientX: bounds.left + bounds.width / 2,
          clientY: bounds.top + bounds.height / 2,
        });
      });
      cy.get(zoomSelector)
        .should(($zoom) => {
          expect(Number.parseInt($zoom.text(), 10)).to.be.greaterThan(Number.parseInt(initial, 10));
        })
        .invoke('text')
        .then((enlarged) => {
          cy.get(viewportSelector).trigger('wheel', {
            eventConstructor: 'WheelEvent',
            deltaY: 120,
            cancelable: true,
          });
          cy.get(zoomSelector).should(($zoom) => {
            expect(Number.parseInt($zoom.text(), 10)).to.be.lessThan(Number.parseInt(enlarged, 10));
          });
        });
    });
}

export function revealCardDetails(joinCount: number): void {
  cy.get('[data-slot="canvas-relational-tree-fit"]').click();
  cy.get('[data-slot="canvas-relational-card-detail"]').should('not.exist');
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').each(($card) => {
    cy.wrap($card).as('detailCard');
    revealWorkbenchCard('@detailCard');
    cy.wrap($card).closest('li').find('[data-slot="canvas-relational-node-expand"]').click();
  });
  cy.get('[data-slot="canvas-relational-card-detail"]').should('have.length', joinCount);
  cy.get('[data-slot="canvas-relational-card-detail"]').each(($detail) => {
    cy.wrap($detail)
      .find('[data-slot="canvas-relational-expression-node"]')
      .should('have.length.greaterThan', 2);
    expect($detail.attr('data-relation-id')).to.equal(
      $detail.find('[data-slot="canvas-relational-expression-tree"]').attr('data-relation-id')
    );
  });
}
