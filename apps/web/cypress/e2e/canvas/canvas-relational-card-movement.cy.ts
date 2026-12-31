/** Owned concern: real card gestures move geometry without invoking semantic commands or queries. */
import { getE2eApiCalls } from '../../support/e2eApiStub';
import {
  assertReachableTerminal,
  verifyOutputEdgeEnd,
  readWorkbenchCardPosition,
  verifyCompleteTreeFit,
} from '../../support/relationalWorkbench/geometry';
import {
  visitWorkbenchCanvas,
  openWorkbenchModel,
  revealWorkbenchCard,
} from '../../support/relationalWorkbench/navigation';
import { semanticWrites } from '../../support/relationalWorkbench/persistence';
import { moveWorkbenchCard, panWorkbenchViewport } from '../../support/relationalWorkbench/pointer';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

const viewport = '[data-slot="canvas-relational-tree-viewport"]';
const join = `${viewport} [data-slot="canvas-relational-tree-node"][data-operator="join"]`;
const source = `${viewport} [data-slot="canvas-relational-tree-node"][data-operator="read"]:first`;
const output = `${viewport} [data-slot="canvas-relational-tree-output"]`;

describe('Relational card movement', () => {
  beforeEach(() => {
    stubWorkbenchScenario('saved-join');
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    openWorkbenchModel();
    verifyCompleteTreeFit(viewport);
    cy.get(viewport).should('have.css', 'cursor', 'default');
    cy.get(join).should('have.css', 'cursor', 'crosshair');
  });

  it('moves through the world origin after panning and Fits signed cards without writes', () => {
    cy.get(source).then(($card) => {
      const held = $card[0]!;
      const before = readWorkbenchCardPosition(held);
      const tree = Cypress.$('[data-slot="canvas-relational-tree"]')[0]!;
      const zoom = Number(tree.style.zoom);
      const otherCards = Cypress.$(`${viewport} [data-slot="canvas-relational-tree-node"]`)
        .toArray()
        .filter((card) => card !== held)
        .map((card) => ({ card, position: readWorkbenchCardPosition(card) }));
      const outputStyle = Cypress.$(output).attr('style');
      const writes = semanticWrites('join-transform').length;
      const queries = /\/(data-sample|preview|runs|execute)(\/|$)/;
      const requests = getE2eApiCalls(queries).length;
      panWorkbenchViewport(viewport, 240, 160);
      moveWorkbenchCard(source, -(before.x + 80) * zoom, -(before.y + 60) * zoom);
      cy.get(source).should(($moved) => {
        expect($moved[0]).to.equal(held);
        expect(readWorkbenchCardPosition($moved[0]).x).to.be.closeTo(-80, 2);
        expect(readWorkbenchCardPosition($moved[0]).y).to.be.closeTo(-60, 2);
        for (const other of otherCards)
          expect(readWorkbenchCardPosition(other.card)).to.deep.equal(other.position);
        expect(Cypress.$(output).attr('style')).to.equal(outputStyle);
      });
      verifyCompleteTreeFit(viewport);
      cy.get(source).should(($moved) => {
        expect(readWorkbenchCardPosition($moved[0]).x).to.be.closeTo(-80, 2);
        expect(readWorkbenchCardPosition($moved[0]).y).to.be.closeTo(-60, 2);
      });
      cy.then(() => {
        expect(semanticWrites('join-transform')).to.have.length(writes);
        expect(getE2eApiCalls(queries)).to.have.length(requests);
      });
    });
  });

  it('moves a JOIN and its ports at the actual zoom without opening properties or saving', () => {
    cy.get(join).then(($card) => {
      const before = readWorkbenchCardPosition($card[0]);
      const tree = Cypress.$('[data-slot="canvas-relational-tree"]')[0];
      if (tree === undefined) throw new Error('Expected the relational tree zoom surface.');
      const zoom = Number(tree.style.zoom);
      const writes = semanticWrites('join-transform').length;
      const dataRequests = /\/(data-sample|preview|runs|execute)(\/|$)/;
      const requests = getE2eApiCalls(dataRequests).length;
      moveWorkbenchCard(join, 40, 24);
      cy.get(join).should(($moved) => {
        const after = readWorkbenchCardPosition($moved[0]);
        expect(after.x).to.be.closeTo(before.x + 40 / zoom, 2);
        expect(after.y).to.be.closeTo(before.y + 24 / zoom, 2);
      });
      cy.get('[data-slot="canvas-relational-tree-input-label"]')
        .first()
        .should(($port) => {
          const coordinates = $port
            .attr('transform')!
            .match(/[\d.]+/g)!
            .map(Number);
          expect(coordinates[0]).to.be.closeTo(before.x + 40 / zoom - 24, 2);
        });
      cy.get('[data-slot="canvas-relational-tree-inline-editor"]:visible').should('not.exist');
      cy.get(viewport).should('have.attr', 'data-panning', 'false');
      cy.then(() => {
        expect(semanticWrites('join-transform')).to.have.length(writes);
        expect(getE2eApiCalls(dataRequests)).to.have.length(requests);
      });
      cy.get(join).click();
      cy.get('[data-slot="canvas-relational-tree-inline-editor"]').should('be.visible');
      cy.get('[data-slot="canvas-relational-edit"]').click();
      cy.get('[data-slot="canvas-relational-tree-draft-viewport"] [data-operator="join"]').should(
        ($editing) => {
          const after = readWorkbenchCardPosition($editing[0]);
          expect(after.x).to.be.closeTo(before.x + 40 / zoom, 2);
          expect(after.y).to.be.closeTo(before.y + 24 / zoom, 2);
        }
      );
    });
  });

  it('moves a source with pointer and keyboard and retains normal card navigation', () => {
    cy.get(source).then(($card) => {
      const before = readWorkbenchCardPosition($card[0]);
      const writes = semanticWrites('join-transform').length;
      cy.get(source).focus().type('{alt}{rightarrow}{alt}');
      cy.get(source).should(($moved) => {
        expect(readWorkbenchCardPosition($moved[0])).to.deep.equal({
          x: before.x + 10,
          y: before.y,
        });
      });
      moveWorkbenchCard(source, 20, 12);
      cy.get(source).should(($moved) => {
        const after = readWorkbenchCardPosition($moved[0]);
        expect(after.x).to.be.greaterThan(before.x + 10);
        expect(after.y).to.be.greaterThan(before.y);
      });
      verifyCompleteTreeFit(viewport);
      cy.get('[data-slot="canvas-relational-tree-arrange"]').click();
      cy.get(source).should(($arranged) =>
        expect(readWorkbenchCardPosition($arranged[0])).to.deep.equal(before)
      );
      const relationId = $card.attr('data-relation-id')!;
      cy.get(source).click();
      cy.get(`[data-slot="canvas-relational-tree-node"][data-relation-id="${relationId}"]`).should(
        'have.attr',
        'aria-selected',
        'true'
      );
      cy.then(() => expect(semanticWrites('join-transform')).to.have.length(writes));
    });
  });

  it('reserves lexical detail around manual positions without remounting or saving on zoom', () => {
    cy.get(source).focus().type('{alt}{rightarrow}{alt}');
    const cards = '[data-slot="canvas-relational-tree-node"]';
    cy.get(cards).then(($before) => {
      const nodes = $before.toArray();
      const compact = nodes.map((card) => readWorkbenchCardPosition(card));
      const writes = semanticWrites('join-transform').length;
      const requests = getE2eApiCalls(/data-sample/, 'GET').length;
      for (let step = 0; step < 5; step++)
        cy.get('[data-slot="canvas-model-editor"] button[aria-label="Zoom in"]').click();
      cy.get('[data-slot="canvas-relational-card-detail"]').should('have.length.greaterThan', 0);
      cy.get(cards).should(($expanded) => {
        expect($expanded.toArray()).to.deep.equal(nodes);
        const bounds = $expanded
          .toArray()
          .map((card) => card.closest('li')!.getBoundingClientRect());
        for (const [index, card] of bounds.entries()) {
          for (const other of bounds.slice(index + 1))
            expect(
              card.left < other.right &&
                card.right > other.left &&
                card.top < other.bottom &&
                card.bottom > other.top,
              'expanded cards overlap'
            ).to.equal(false);
        }
      });
      for (let step = 0; step < 5; step++)
        cy.get('[data-slot="canvas-model-editor"] button[aria-label="Zoom out"]').click();
      cy.get(cards).should(($collapsed) => {
        expect($collapsed.toArray()).to.deep.equal(nodes);
        expect($collapsed.toArray().map((card) => readWorkbenchCardPosition(card))).to.deep.equal(
          compact
        );
      });
      cy.then(() => {
        expect(semanticWrites('join-transform')).to.have.length(writes);
        expect(getE2eApiCalls(/data-sample/, 'GET')).to.have.length(requests);
      });
    });
  });

  it('drags through expanded spacing without a coordinate jump, remount or implicit request', () => {
    cy.get(join).closest('li').find('[data-slot="canvas-relational-node-expand"]').click();
    cy.get('[data-slot="canvas-relational-card-detail"]').should('exist');
    cy.get(source).then(($card) => {
      const card = $card[0];
      const before = readWorkbenchCardPosition(card);
      const tree = Cypress.$('[data-slot="canvas-relational-tree"]')[0];
      if (tree === undefined) throw new Error('Expected the relational tree zoom surface.');
      const zoom = Number(tree.style.zoom);
      const writes = semanticWrites('join-transform').length;
      const queries = /\/(data-sample|preview|runs|execute)(\/|$)/;
      const requests = getE2eApiCalls(queries).length;
      let displacement = 0;
      for (const delta of [220, -8, 8, -8, 8]) {
        displacement += delta;
        const expected = before.y + displacement;
        moveWorkbenchCard(source, 0, delta * zoom);
        cy.get(source).should(($moved) => {
          expect($moved[0]).to.equal(card);
          expect(readWorkbenchCardPosition($moved[0]).y).to.be.closeTo(expected, 1);
        });
      }
      cy.then(() => {
        expect(semanticWrites('join-transform')).to.have.length(writes);
        expect(getE2eApiCalls(queries)).to.have.length(requests);
      });
    });
  });

  for (const width of [1024, 1440]) {
    it(`keeps the terminal edge and its action accessible beside Properties at ${width}px`, () => {
      cy.viewport(width, 820);
      cy.get(join).click({ scrollBehavior: false });
      cy.get('[data-slot="canvas-relational-tree-inline-editor"]:visible').should('be.visible');
      assertReachableTerminal(viewport);
      cy.get('[data-slot="canvas-relational-tree-output-open"]').click({ scrollBehavior: false });
      cy.get('[data-slot="canvas-model-output-inspector"]').should('be.visible');
      cy.get('[data-slot="canvas-relational-output-edge-action"]').focus();
      cy.focused().should('have.attr', 'data-slot', 'canvas-relational-output-edge-action');
      cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
    });
  }

  it('moves Output, selects its properties and disconnects the focused connection with Delete', () => {
    cy.get(output).then(($output) => {
      const initialOutput = $output[0];
      if (initialOutput === undefined) throw new Error('Expected the relational Output card.');
      const before = readWorkbenchCardPosition(initialOutput);
      const tree = Cypress.$('[data-slot="canvas-relational-tree"]')[0];
      if (tree === undefined) throw new Error('Expected the relational tree zoom surface.');
      const zoom = Number(tree.style.zoom);
      moveWorkbenchCard(output, 40, 24);
      cy.get(output).should(($moved) => {
        const moved = $moved[0];
        if (moved === undefined) throw new Error('Expected the moved relational Output card.');
        expect(Number.parseFloat(moved.style.left)).to.be.closeTo(before.x + 40 / zoom, 2);
        expect(Number.parseFloat(moved.style.top)).to.be.closeTo(before.y + 24 / zoom, 2);
        verifyOutputEdgeEnd(moved);
      });
    });
    // The midpoint offers insertion. Select the connection itself near its source.
    cy.get<SVGPathElement>('[data-slot="canvas-relational-output-edge-action"]').then(($edge) => {
      const path = $edge[0]!;
      const point = path
        .getPointAtLength(path.getTotalLength() / 4)
        .matrixTransform(path.getScreenCTM()!);
      const rect = path.getBoundingClientRect();
      cy.wrap($edge).click(point.x - rect.left, point.y - rect.top, { scrollBehavior: false });
    });
    cy.get('[data-slot="canvas-relational-output-edge"]').should('exist');
    cy.get('[data-slot="canvas-model-output-inspector"]').should('be.visible');
    cy.get('[data-slot="canvas-relational-output-edge-action"]').focus();
    cy.focused().should('have.attr', 'data-slot', 'canvas-relational-output-edge-action');
    cy.press(Cypress.Keyboard.Keys.DELETE);
    cy.get('[data-slot="canvas-relational-output-edge"]').should('not.exist');
    cy.get('[data-slot="canvas-relational-output-input-port"]').should(
      'not.have.attr',
      'data-connected'
    );
    // Finish this edit through the UI before the next case navigates away.
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get('[data-slot="canvas-relational-output-edge"]').should('exist');
    cy.get('[data-slot="canvas-relational-output-input-port"]').should(
      'have.attr',
      'data-connected',
      'true'
    );
    cy.get('[data-slot="canvas-relational-tree-cancel"]').should('not.exist');
  });

  for (const axis of ['horizontal', 'vertical'] as const) {
    it(`keeps the held card under the pointer when the ${axis} layout bounds contract`, () => {
      cy.get(join).click();
      cy.get(source).closest('li').find('[data-slot="canvas-relational-node-expand"]').click();
      for (let step = 0; step < 5; step++)
        cy.get('[data-slot="canvas-relational-tree-zoom"]')
          .siblings('button[aria-label="Zoom in"]')
          .click();
      if (axis === 'vertical') {
        revealWorkbenchCard(output);
        cy.get(output)
          .find('[data-slot="canvas-relational-tree-output-open"]')
          .type('{alt}{shift}' + '{downarrow}'.repeat(20));
      }
      revealWorkbenchCard(output);
      cy.get(output).then(($card) => {
        const held = $card[0];
        if (held === undefined) throw new Error('Expected the held relational Output card.');
        const before = held.getBoundingClientRect();
        const writes = semanticWrites('join-transform').length;
        const requests = getE2eApiCalls(/\/(data-sample|preview|runs|execute)(\/|$)/).length;
        const dx = axis === 'horizontal' ? -100 : 0;
        const dy = axis === 'vertical' ? -100 : 0;
        moveWorkbenchCard(output, dx, dy, (element, stepX, stepY) => {
          expect(element).to.equal(held);
          const bounds = element.getBoundingClientRect();
          const surface = element.closest(viewport)!;
          expect(
            [surface.scrollLeft, surface.scrollTop],
            'no competing native camera'
          ).to.deep.equal([0, 0]);
          expect(bounds.left, 'held card follows horizontal pointer').to.be.closeTo(
            before.left + stepX,
            1
          );
          expect(bounds.top, 'held card follows vertical pointer').to.be.closeTo(
            before.top + stepY,
            1
          );
        });
        cy.get(output).should(($released) => {
          const released = $released[0];
          if (released === undefined)
            throw new Error('Expected the released relational Output card.');
          expect(released.getBoundingClientRect().left).to.be.closeTo(before.left + dx, 1);
          expect(released.getBoundingClientRect().top).to.be.closeTo(before.top + dy, 1);
        });
        verifyCompleteTreeFit(viewport);
        cy.then(() => {
          expect(semanticWrites('join-transform')).to.have.length(writes);
          expect(getE2eApiCalls(/\/(data-sample|preview|runs|execute)(\/|$)/)).to.have.length(
            requests
          );
        });
      });
    });
  }

  it('pans a completely fitting diagram in both directions without scroll or changing card positions', () => {
    for (let step = 0; step < 2; step++)
      cy.get('[data-slot="canvas-model-editor"] button[aria-label="Zoom out"]').click();
    cy.get('[data-slot="canvas-relational-tree"]').should(($tree) => {
      expect(Number($tree[0]!.style.zoom), 'fit below 100%').to.be.lessThan(1);
    });
    cy.get('[data-slot="canvas-relational-tree-pan"]').should('not.exist');
    cy.get(viewport)
      .should('have.css', 'cursor', 'default')
      .and('have.css', 'overflow-x', 'clip')
      .and('have.css', 'overflow-y', 'clip');
    cy.get(source).should('have.css', 'cursor', 'crosshair');
    cy.get(source).then(($card) => {
      const before = readWorkbenchCardPosition($card[0]);
      const bounds = $card[0]!.getBoundingClientRect();
      const writes = semanticWrites('join-transform').length;
      let x = 0,
        y = 0;
      for (const [dx, dy] of [
        [40, 24],
        [-40, -24],
      ] as const) {
        x += dx;
        y += dy;
        const expectedX = x,
          expectedY = y;
        panWorkbenchViewport(viewport, dx, dy, () => {
          cy.get(viewport)
            .should('have.attr', 'data-panning', 'true')
            .and('have.css', 'cursor', 'grabbing');
        });
        cy.get(source).should(($panned) => {
          const after = $panned[0]!.getBoundingClientRect();
          expect(after.left).to.be.closeTo(bounds.left + expectedX, 1);
          expect(after.top).to.be.closeTo(bounds.top + expectedY, 1);
        });
      }
      cy.get(viewport).should(($panned) => {
        expect([$panned[0]!.scrollLeft, $panned[0]!.scrollTop]).to.deep.equal([0, 0]);
      });
      cy.get(source).should(($same) =>
        expect(readWorkbenchCardPosition($same[0])).to.deep.equal(before)
      );
      cy.get('[data-slot="canvas-relational-tree-inline-editor"]:visible').should('not.exist');
      cy.get(viewport).should('have.css', 'cursor', 'default');
      cy.get(source).should('have.css', 'cursor', 'crosshair');
      cy.then(() => expect(semanticWrites('join-transform')).to.have.length(writes));
      cy.get(join).then(($join) => {
        const beforeClick = $join[0]!.getBoundingClientRect();
        moveWorkbenchCard(join, 0, 0);
        cy.get('[data-slot="canvas-relational-tree-inline-editor"]').should('be.visible');
        cy.get(join).should(($selected) => {
          const after = $selected[0]!.getBoundingClientRect();
          expect(after.left, 'properties preserve camera x').to.be.closeTo(beforeClick.left, 1);
          expect(after.top, 'properties preserve camera y').to.be.closeTo(beforeClick.top, 1);
        });
      });
    });
  });
});
