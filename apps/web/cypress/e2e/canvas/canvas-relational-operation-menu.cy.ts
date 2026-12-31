/** Owned concern: discover operations with keyboard, without changing semantics until Apply. */
import {
  openWorkbenchModel,
  visitWorkbenchCanvas,
  setWorkbenchInputsOpen,
} from '../../support/relationalWorkbench/navigation';
import { workbenchOperationSearch } from '../../support/relationalWorkbench/operationMenu';
import { semanticWrites } from '../../support/relationalWorkbench/persistence';
import { panWorkbenchViewport } from '../../support/relationalWorkbench/pointer';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

const trigger = '[data-slot="canvas-operation-menu-trigger"]';
const draftViewport = '[data-slot="canvas-relational-tree-draft-viewport"]';
const stagedCards = `${draftViewport} [data-pending-operation="true"]`;

function preparePannedModel(viewport: string): void {
  cy.get('[data-slot="canvas-relational-tree-zoom"]')
    .parent()
    .find('button[aria-label="Zoom in"]')
    .click();
  panWorkbenchViewport(viewport, 640, 42);
  cy.get(viewport).children().first().invoke('css', 'translate').as('camera', { type: 'static' });
  cy.get('[data-slot="canvas-relational-tree-zoom"]').invoke('text').as('zoom', { type: 'static' });
}

function expectNewOperationInView(): void {
  cy.get(stagedCards)
    .last()
    .should(($card) => {
      const card = $card[0]!.getBoundingClientRect();
      const frame = $card[0]!.closest(draftViewport)!.getBoundingClientRect();
      expect(card.left).to.be.at.least(frame.left - 1);
      expect(card.right).to.be.at.most(frame.right + 1);
      expect(card.top).to.be.at.least(frame.top - 1);
      expect(card.bottom).to.be.at.most(frame.bottom + 1);
    });
  cy.get<string>('@camera').then((camera) => {
    cy.get(draftViewport).children().first().should('have.css', 'translate', camera);
  });
  cy.get<string>('@zoom').then((zoom) => {
    cy.get('[data-slot="canvas-relational-tree-zoom"]').should('have.text', zoom);
  });
}

function resolveModelBackgroundPlacement(surface: HTMLElement): {
  pointerPosition: { x: number; y: number };
  expectedPosition: { x: number; y: number };
} {
  const bounds = surface.getBoundingClientRect();
  const content = surface.querySelector<HTMLElement>(
    '[data-slot="canvas-relational-tree"], [data-slot="canvas-relational-tree-draft"]'
  )!;
  const background = new Set<Element | null>([
    surface,
    content,
    surface.querySelector('[data-slot="canvas-relational-tree-layout"]'),
  ]);
  let point: { x: number; y: number } | undefined;
  for (let y = 8; y < bounds.height && point == null; y += 24) {
    for (let x = 8; x < bounds.width && point == null; x += 24) {
      if (background.has(surface.ownerDocument.elementFromPoint(bounds.left + x, bounds.top + y)))
        point = { x, y };
    }
  }
  expect(point, 'visible background belonging to this Model viewport').not.to.equal(undefined);
  const contentBounds = content.getBoundingClientRect();
  const zoom = Number.parseFloat(content.style.zoom);
  const expectedPosition = {
    x: (bounds.left + point!.x - contentBounds.left) / zoom,
    y: (bounds.top + point!.y - contentBounds.top) / zoom,
  };
  return { pointerPosition: point!, expectedPosition };
}

function addFilterFromBackground(viewportSelector: string): void {
  let expectedPosition = { x: 0, y: 0 };
  let pointerPosition = { x: 0, y: 0 };
  let zoomBefore = '';
  cy.get('[data-slot="canvas-relational-tree-zoom"]')
    .parent()
    .find('button[aria-label="Zoom in"]')
    .click();
  panWorkbenchViewport(viewportSelector, 42, 26);
  cy.get('[data-slot="canvas-relational-tree-zoom"]').then(($zoom) => {
    zoomBefore = $zoom.text();
  });
  cy.get(viewportSelector).then(($viewport) => {
    const surface = $viewport[0]!;
    const placement = resolveModelBackgroundPlacement(surface);
    pointerPosition = placement.pointerPosition;
    expectedPosition = placement.expectedPosition;
    cy.get(viewportSelector).dblclick(pointerPosition.x, pointerPosition.y);
  });
  workbenchOperationSearch().should('be.focused').type('{esc}');
  cy.get('[role="listbox"]').should('not.exist');
  cy.get(viewportSelector).should('be.focused');
  cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
  // Reopen at the same pointer after pan/zoom; keyboard search retains the actual placement point.
  cy.get(viewportSelector).then(() =>
    cy.get(viewportSelector).dblclick(pointerPosition.x, pointerPosition.y)
  );
  cy.get('[data-slot="canvas-model-editor"]').screenshot(
    viewportSelector.includes('draft')
      ? 'model-background-add--pending'
      : 'model-background-add--applied'
  );
  workbenchOperationSearch().should('be.focused').type('Filter');
  cy.get('[role="option"][data-selected="true"]').should('have.attr', 'data-operation', 'filter');
  workbenchOperationSearch().type('{enter}');
  cy.get('[role="listbox"]').should('not.exist');
  cy.get('[data-pending-operation="true"] [data-operator="filter"]').should('have.length', 1);
  cy.get('[data-slot="canvas-relational-tree-zoom"]').should(($zoom) => {
    expect($zoom.text()).to.equal(zoomBefore);
  });
  cy.get('[data-pending-operation="true"] [data-operator="filter"]')
    .closest('[data-slot="canvas-relational-card"]')
    .should(($card) => {
      expect(Number.parseFloat($card[0]!.style.left)).to.be.closeTo(expectedPosition.x, 1);
      expect(Number.parseFloat($card[0]!.style.top)).to.be.closeTo(expectedPosition.y, 1);
    });
  cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
  // Retire this test's staged edit through its real owner before browser isolation navigates away.
  cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
  cy.get('[data-pending-operation="true"]').should('not.exist');
  cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
}

describe('Compact semantic operation menu', () => {
  beforeEach(() => {
    stubWorkbenchScenario('pending-join');
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    openWorkbenchModel();
  });
  it('keeps one entry at rest, searches all groups and restores focus without writes', () => {
    cy.get('[data-slot="canvas-relational-tree-operation-shelf"]').should(($shelf) => {
      expect($shelf[0]!.getBoundingClientRect().height, 'no strip above the canvas').to.equal(0);
      expect($shelf.find('button')).to.have.length(1);
    });
    cy.get(trigger).should('have.attr', 'aria-label', 'Add operation').and('have.text', '');
    cy.get('[role="listbox"]').should('not.exist');
    cy.get(trigger)
      .focus()
      .should('be.focused')
      .then(() => cy.press(Cypress.Keyboard.Keys.ENTER));
    workbenchOperationSearch().should('be.focused');
    cy.get('[data-operation="filter"]')
      .should('have.attr', 'aria-disabled', 'false')
      .and('have.attr', 'draggable', 'true');
    workbenchOperationSearch().type('does-not-exist');
    cy.contains('No matching operations.').should('be.visible');
    workbenchOperationSearch().type('{esc}');
    cy.get(trigger).should('be.focused');
    cy.get('[role="listbox"]').should('not.exist');
    cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
  });
  it('shares background Add, keyboard search and pointer placement in a pending Model', () => {
    // A pending Model must use the same Add command as its toolbar without requiring a canonical tree.
    addFilterFromBackground('[data-slot="canvas-relational-tree-draft-viewport"]');
  });
  it('places a pending Filter without an Input and cancels without semantic writes', () => {
    cy.get('[data-slot="canvas-relational-tree-node"][data-operator="read"]').should('not.exist');
    preparePannedModel(draftViewport);
    cy.get(trigger).click();
    cy.get('[data-operation="filter"]').scrollIntoView().click();
    cy.get('[data-pending-operation="true"] [data-operator="filter"]').should('exist');
    cy.get('[data-slot="canvas-staged-operation-inspector"]')
      .should('contain.text', 'Pending')
      .find('[data-slot="canvas-staged-operation-input-property"]')
      .should('contain.text', 'Missing');
    expectNewOperationInView();
    cy.get(trigger).click();
    cy.get('[data-operation="filter"]').scrollIntoView().click();
    expectNewOperationInView();
    cy.get(stagedCards).should(($cards) => {
      expect($cards).to.have.length(2);
      const first = $cards[0]!.getBoundingClientRect();
      const second = $cards[1]!.getBoundingClientRect();
      const overlapX = Math.min(first.right, second.right) - Math.max(first.left, second.left);
      const overlapY = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
      expect(Math.min(overlapX, overlapY), 'space between the two new cards').to.be.at.most(0);
    });
    cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get('[data-pending-operation="true"]').should('not.exist');
    cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
  });
  it('chooses the exact JOIN by search and keyboard, then cancels without persisting it', () => {
    setWorkbenchInputsOpen(true);
    cy.contains('[data-slot="canvas-relational-tree-source"]', 'customers').click();
    cy.contains('[data-slot="canvas-relational-tree-source"]', 'orders').click();
    setWorkbenchInputsOpen(false);
    cy.get(trigger).click();
    for (const heading of ['Joins and sets', 'Transform', 'Order and limit']) {
      cy.contains('[cmdk-group-heading]', heading).find('svg').should('exist');
    }
    for (const [join, region] of Object.entries({
      inner_join: 'intersection',
      left_join: 'left',
      right_join: 'right',
      full_outer_join: 'union',
    })) {
      cy.get(`[data-operation="${join}"] [data-region]`).should('have.attr', 'data-region', region);
    }
    cy.screenshot('operation-menu-groups');
    workbenchOperationSearch().type('LEFT JOIN');
    cy.get('[data-operation="left_join"]')
      .should('have.css', 'font-family')
      .and('contain', 'sans-serif');
    cy.get('[role="option"][data-selected="true"]').should('contain.text', 'LEFT JOIN');
    workbenchOperationSearch().type('{enter}');
    cy.get('[role="listbox"]').should('not.exist');
    cy.get('[data-operator="join"]').should('contain.text', 'LEFT JOIN');
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get('[data-operator="join"]').should('not.exist');
    cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
  });
  it('keeps the menu inside a narrow viewport and closes on outside activation', () => {
    cy.viewport(820, 700);
    cy.get(trigger).click();
    cy.get('[data-slot="popover-content"]').then(($menu) => {
      const bounds = $menu[0]!.getBoundingClientRect();
      expect(bounds.left).to.be.at.least(0);
      expect(bounds.right).to.be.at.most(820);
    });
    cy.get('[data-canvas-operation-palette]')
      .contains('Connect the inputs after adding the operation.')
      .should('be.visible');
    cy.get('[data-operation="inner_join"]').should('not.have.attr', 'aria-disabled', 'true');
    cy.screenshot('compact-operation-menu');
    cy.get('[data-slot="canvas-explorer-catalogue-search"]:visible').click();
    cy.get('[role="listbox"]').should('not.exist');
    setWorkbenchInputsOpen(true);
    cy.get('[data-slot="canvas-relational-tree-source"]').first().click();
    setWorkbenchInputsOpen(false);
    cy.get('[role="listbox"]').should('not.exist');
    cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get('[data-slot="canvas-relational-tree-node"][data-operator="read"]').should('not.exist');
    cy.get('[data-slot="canvas-relational-tree-cancel"]').should('not.exist');
  });
});

describe('Applied Model background Add entry', () => {
  it('places an operation inside the visible graph after the staged inspector opens', () => {
    stubWorkbenchScenario('saved-join');
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    openWorkbenchModel();
    preparePannedModel('[data-slot="canvas-relational-tree-viewport"]');
    cy.get(trigger).click();
    workbenchOperationSearch().type('Filter{enter}');
    cy.get('[data-slot="canvas-staged-operation-inspector"]').should('be.visible');
    expectNewOperationInView();
    cy.get(draftViewport).screenshot('operation-in-active-viewport');
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.then(() => expect(semanticWrites('join-transform')).to.have.length(0));
  });

  it('opens the same operation menu and stages at the projected point without applying', () => {
    // Opening from an applied view must retain its command and layout session when staging begins.
    stubWorkbenchScenario('saved-join');
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    openWorkbenchModel();
    addFilterFromBackground('[data-slot="canvas-relational-tree-viewport"]');
  });
});
