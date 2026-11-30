/** Geometry, metadata privacy and accessible contents of the model Properties inspector. */
import { pressNativeKey } from '../nativeKeyboard';

const summary = '[data-slot="node-property-relationship-summary"]';
const direction = '[data-slot="node-property-relationship-direction"]';
const node = '[data-slot="node-property-relationship-node"]';
const relation = '[data-slot="node-property-relationship-relation"]';
const connection = '[data-slot="node-property-relationship-connection"]';

function readInspectorText(root: Element): string {
  const attributes = [root, ...root.querySelectorAll('*')].flatMap((element) =>
    ['title', 'aria-label', 'aria-description'].map((name) => element.getAttribute(name))
  );
  return [root.textContent, ...attributes].join(' ');
}

function assertInsideInspector(element: Element): DOMRect {
  const panel = element
    .closest('[data-slot="canvas-node-workbench-panel"]')!
    .getBoundingClientRect();
  const bounds = element.getBoundingClientRect();
  expect(bounds.left, element.getAttribute('data-slot') ?? element.tagName).to.be.at.least(
    Math.max(0, panel.left)
  );
  expect(bounds.right, element.getAttribute('data-slot') ?? element.tagName).to.be.at.most(
    Math.min(element.ownerDocument.defaultView!.innerWidth, panel.right)
  );
  return bounds;
}

function assertRelationshipLine(header: HTMLElement): void {
  const centers = [direction, node, relation].map((selector) => {
    const bounds = assertInsideInspector(header.querySelector(selector)!);
    return bounds.top + bounds.height / 2;
  });
  expect(
    Math.max(...centers) - Math.min(...centers),
    'direction, node and relation share one business line'
  ).to.be.lessThan(1);
}

export function assertRelationshipSummary(idLabels: boolean): void {
  const records = '[data-slot="node-property-relationship-record"]';
  const names = idLabels ? ['-', '-'] : ['Orders source', 'Orders sink'];
  cy.get(records)
    .should('have.length', 2)
    .each(($record, index) => {
      cy.wrap($record).within(() => {
        cy.get(summary).should('be.visible');
        cy.get(direction).should('have.text', index === 0 ? 'Input' : 'Output');
        cy.get(node).should('have.text', names[index]);
        cy.get(relation)
          .should('be.visible')
          .invoke('text')
          .should('match', /^lineage$/i);
        cy.get(summary).should(($header) => assertRelationshipLine($header[0]!));
        if (index === 0) {
          cy.get(connection)
            .should('have.text', 'postgres · canvas-e2e-postgres')
            .and(($context) => {
              const header = $record[0]!.querySelector(summary)!.getBoundingClientRect();
              const bounds = $context[0]!.getBoundingClientRect();
              expect(bounds.top, 'connection is secondary context').to.be.at.least(header.bottom);
              expect($context[0]!.scrollWidth).to.be.at.most($context[0]!.clientWidth + 1);
            });
        } else cy.get(connection).should('not.exist');
        cy.get('dt, dl').should('not.exist');
      });
    });
  cy.get(records).should(($records) => {
    for (const record of $records) {
      const accessibleText = readInspectorText(record);
      expect(accessibleText).not.to.include('source-orders');
      expect(accessibleText).not.to.include('sink-orders');
      expect(accessibleText).not.to.match(/nodeId|Node ID|direction:|relation:|connection:/);
    }
  });
  cy.viewport(1100, 600);
  cy.get(relation).should(($relations) => {
    for (const element of $relations) assertInsideInspector(element);
  });
}

function assertCompactColumnLayout(summaries: string): void {
  for (const [width, height] of [
    [1366, 768],
    [1920, 1080],
    [3440, 1440],
  ]) {
    cy.viewport(width!, height!);
    cy.get(summaries).should(($summaries) => {
      expect([...$summaries].map((summary) => summary.textContent)).to.deep.equal([
        'order_id',
        'customer',
        'amount',
        'status',
        'created_at',
        'region',
      ]);
      for (const summary of $summaries) {
        const window = summary.ownerDocument.defaultView!;
        const style = window.getComputedStyle(summary);
        expect(style.fontSize, 'logical column summary text').to.equal('12px');
        expect(style.lineHeight, 'logical column summary line').to.equal('16px');
        expect(summary.getBoundingClientRect().height, 'single-line summary height').to.be.within(
          28,
          28.5
        );
        const name = summary.querySelector('span')!;
        expect(name.getBoundingClientRect().height, 'one complete name line').to.equal(16);
        const arrow = summary.querySelector('[data-slot="node-property-column-disclosure-arrow"]')!;
        expect(arrow.getBoundingClientRect().width, 'compact chevron width').to.equal(12);
        expect(arrow.getBoundingClientRect().height, 'compact chevron height').to.equal(12);
      }
    });
  }
}

function assertExpandedColumnMetadata(
  details: Element,
  technicalFieldIds: readonly string[]
): void {
  const labels = [...details.querySelectorAll('dt')].map((label) =>
    label.textContent?.trim().toLowerCase()
  );
  expect(labels, 'complete business metadata').to.deep.equal([
    'type',
    'nullable',
    'key',
    'default',
    'comment',
    'source',
    'selection',
  ]);
  expect(labels, 'English Reference label stays private').not.to.include('reference');
  expect(labels, 'Spanish Reference label stays private').not.to.include('referencia');
  const accessibleText = readInspectorText(details);
  for (const fieldId of technicalFieldIds) {
    expect(accessibleText, 'canonical field identities stay private').not.to.include(fieldId);
  }
}

function assertCustomerColumnValues(values: JQuery<HTMLElement>): void {
  const contents = [...values].map((value) => value.textContent);
  expect(contents, 'complete expanded type').to.include('text');
  expect(contents, 'complete expanded nullability').to.include('not null');
  expect(contents, 'complete expanded origin').to.include('Orders source');
  expect(contents, 'complete expanded publication selection').to.include('available');
  for (const value of values) {
    expect(value.scrollWidth, 'expanded metadata stays in its panel').to.be.at.most(
      value.clientWidth + 1
    );
  }
}

export function assertModelColumnDisclosures(technicalFieldIds: readonly string[]): void {
  const disclosures = '[data-slot="node-property-column-disclosure"]';
  const summaries = `${disclosures} > summary`;
  cy.get(disclosures).should('have.length', 6).and('not.have.attr', 'open');
  assertCompactColumnLayout(summaries);
  cy.viewport(1366, 768);
  cy.get('[data-slot="canvas-node-workbench-panel"]').screenshot('model-columns-compact-six-rows');
  cy.contains(summaries, /^customer$/).as('customerSummary');
  cy.get('[data-slot="node-property-column-list"]')
    .parent('[role="region"]')
    .focus()
    .should('be.focused');
  cy.press(Cypress.Keyboard.Keys.TAB);
  cy.contains(summaries, /^order_id$/).should('be.focused');
  cy.press(Cypress.Keyboard.Keys.TAB);
  cy.get('@customerSummary').should('be.focused');
  pressNativeKey('Enter');
  cy.get('@customerSummary')
    .should('be.focused')
    .parent('details')
    .should('have.prop', 'open', true)
    .and(($details) => assertExpandedColumnMetadata($details[0]!, technicalFieldIds));
  cy.get('@customerSummary').parent('details').find('dd').should(assertCustomerColumnValues);
  cy.get(`${disclosures}[open]`).should('have.length', 1);
  cy.press(Cypress.Keyboard.Keys.SPACE);
  cy.get('@customerSummary')
    .should('be.focused')
    .parent('details')
    .should('have.prop', 'open', false);
  cy.contains(summaries, /^created_at$/)
    .click()
    .parent('details')
    .should('have.prop', 'open', true);
  cy.contains(summaries, /^created_at$/)
    .parent('details')
    .find('dd')
    .should(($values) => {
      expect(
        [...$values].map((value) => value.textContent),
        'complete expanded timestamp type'
      ).to.include('timestamp');
    });
  cy.get(`${disclosures}[open]`).should('have.length', 1);
  cy.get('[data-slot="canvas-node-workbench-panel"]').screenshot('model-columns-compact-expanded');
}
