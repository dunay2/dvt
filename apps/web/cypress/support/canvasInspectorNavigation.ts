/** Exercise the same inspector navigation in the full and divided Flow surfaces. */
import { getE2eApiCalls } from './e2eApiStub';
import { pressNativeKey } from './nativeKeyboard';
import { visitWorkbenchCanvas } from './relationalWorkbench/navigation';
import { stubWorkbenchScenario } from './relationalWorkbench/scenario';

const tabList = '[data-slot="canvas-node-workbench-tabs-list-tablist"]';
const more = '[data-slot="canvas-node-workbench-more-trigger"]';
const compare = '[data-slot="workbench-compare"]';
const code = '[data-slot="canvas-node-workbench-tab-code"]';
const links = '[data-slot="canvas-node-workbench-tab-inputs-outputs"]';
const density = '[data-slot="canvas-card-density"]';

function expectWithin(control: HTMLElement, host: HTMLElement): void {
  const box = control.getBoundingClientRect();
  const bounds = host.getBoundingClientRect();
  const label = control.innerText;
  expect(box.width, label).to.be.greaterThan(0);
  expect(box.left, label + ' left').to.be.at.least(bounds.left - 0.5);
  expect(box.right, label + ' right').to.be.at.most(bounds.right + 0.5);
  expect(box.bottom, label + ' bottom').to.be.at.most(bounds.bottom + 0.5);
  expect(control.scrollWidth, label + ' complete').to.be.at.most(control.clientWidth + 1);
  const hit = control.ownerDocument.elementFromPoint(box.right - 3, box.top + box.height / 2);
  expect(control.contains(hit), label + ' right edge receives clicks').to.equal(true);
}

function expectInspectorBounds(): void {
  cy.get('[data-slot="canvas-node-workbench-panel"] h2')
    .first()
    .should(($title) => {
      const title = $title[0]!;
      expect(title.getBoundingClientRect().width, 'visible model identity').to.be.at.least(
        Math.min(64, title.scrollWidth) - 1
      );
    });
  cy.get('[data-slot="dvt-transform-output-view-selector"]').should(($select) => {
    const selector = $select[0]!;
    const label = selector.parentElement!;
    expectWithin(selector, label);
    expect(selector.clientWidth, 'output label and native arrow').to.be.at.least(
      Math.min(180, label.clientWidth) - 2
    );
  });
  cy.get(tabList).should(($list) => {
    const list = $list[0]!;
    for (const tab of list.querySelectorAll<HTMLElement>('[role="tab"]')) expectWithin(tab, list);
    const menu = list.parentElement!.querySelector<HTMLElement>(more)!;
    expectWithin(menu, list.parentElement!);
  });
}

function exerciseCodeKeys(): void {
  cy.get('[data-slot="canvas-node-workbench-tab-columns"]').click();
  cy.press(Cypress.Keyboard.Keys.RIGHT);
  cy.get(links).should('be.focused');
  cy.press(Cypress.Keyboard.Keys.RIGHT);
  cy.get(code).should('have.attr', 'aria-selected', 'true');
  cy.get('[data-slot="canvas-node-workbench-contained-body"]').should('be.visible');
  cy.get(code).should('be.focused');
  expectInspectorBounds();
  cy.press(Cypress.Keyboard.Keys.LEFT);
  cy.get(links).should('be.focused').and('have.attr', 'aria-selected', 'true');
}

function setCompaction(compact: boolean): void {
  cy.get(density).then(($button) => {
    if ($button.attr('aria-pressed') !== String(compact)) cy.get(density).click();
  });
  cy.get(density).should('have.attr', 'aria-pressed', String(compact));
}

function inputButton(input: string): Cypress.Chainable<JQuery<HTMLButtonElement>> {
  return cy.contains('[data-slot="node-property-relationship-node"]', input).closest('button');
}

function checkRelationship(input: string, pressed: boolean): void {
  inputButton(input).should('have.attr', 'aria-pressed', String(pressed));
}

function verifyLineage(orders: string, customers: string): void {
  setCompaction(false);
  inputButton(orders).click();
  checkRelationship(orders, true);
  checkRelationship(customers, false);
  const edge = '.react-flow__edge[data-testid*="orders"] .react-flow__edge-path';
  cy.get('.react-flow__edge-path[data-lineage-active=true]').should('have.length', 1);
  cy.get(edge).should(($edge) => {
    expect(
      parseFloat(getComputedStyle($edge[0]!).strokeWidth),
      'highlighted width'
    ).to.be.greaterThan(2.5);
  });
  setCompaction(true);
  const marked = '[data-model-id="join-transform"][data-lineage-active="true"]';
  cy.get(marked).should('have.length', 1).and('have.attr', 'data-source-id', 'source-orders');
  inputButton(customers).focus().should('be.focused');
  pressNativeKey('Enter');
  checkRelationship(orders, false);
  checkRelationship(customers, true);
  cy.get(marked).should('have.length', 1).and('have.attr', 'data-source-id', 'source-customers');
  cy.get('[data-slot="canvas-node-workbench-tab-columns"]').click();
  cy.get(marked).should('not.exist');
  cy.get(links).click();
  checkRelationship(customers, false);
}

export function registerInspectorNavigation(): void {
  for (const language of ['es', 'en'] as const) {
    const multi = language === 'es';
    it('keeps focus and complete tab controls through loading and split in ' + language, () => {
      cy.viewport(1440, 900);
      const draft = stubWorkbenchScenario(multi ? 'saved-join' : 'projection', { allowSql: true });
      const model = multi ? 'join-transform' : 'transform-customers';
      visitWorkbenchCanvas(language);
      cy.get('.react-flow__node[data-id="' + model + '"] [data-slot="graph-node-card-code"]').click(
        { scrollBehavior: false }
      );
      cy.get(code).should('have.attr', 'aria-selected', 'true');
      expectInspectorBounds();
      exerciseCodeKeys();
      cy.get(compare).click();
      cy.viewport(1280, 860);
      exerciseCodeKeys();
      cy.get(more).click();
      cy.get('[role="menu"]').should('be.visible');
      cy.press(Cypress.Keyboard.Keys.ESC);
      cy.get(compare).click();
      if (multi) {
        const sourceName = (id: string): string => draft.nodes.find((node) => node.id === id)!.name;
        verifyLineage(sourceName('source-orders'), sourceName('source-customers'));
      }
      cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
    });
  }
}
