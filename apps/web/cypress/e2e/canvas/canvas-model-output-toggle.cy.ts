/** Owned concern: prove Model output authoring and column-menu lifecycle through save and reload. */
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import { getE2eApiCalls } from '../../support/e2eApiStub';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import { openModelOutputs } from '../../support/relationalWorkbench/fieldSelection';
import {
  savedOutputNames,
  stubConnectedModel,
  visitCanvas,
} from '../../support/relationalWorkbench/modelOutputFixture';
import {
  assertModelColumnDisclosures,
  assertRelationshipSummary,
} from '../../support/relationalWorkbench/modelPropertiesAssertions';
import {
  openWorkbenchProperties,
  revisitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { semanticWrites } from '../../support/relationalWorkbench/persistence';
import { hoverWorkbenchCard } from '../../support/relationalWorkbench/pointer';

function modelCard(): Cypress.Chainable<JQuery<HTMLElement>> {
  return cy.get('.react-flow__node[data-id="model-orders"]');
}

function modelColumnRow(name: string): Cypress.Chainable<JQuery<HTMLElement>> {
  return modelCard().contains('[data-slot="graph-node-column-row"]', name);
}

function expectOutput(name: string, output: boolean): void {
  cy.get(
    `[data-slot="canvas-model-output-inspector"] [data-slot="relation-output-toggle"][data-field-name="${name}"]`
  )
    .should('not.be.disabled')
    .and('have.attr', 'data-included', String(output));
}

function openModelColumns(): void {
  modelCard().contains('button[aria-expanded]:visible', 'Columns').should('be.visible').click();
}

function showCustomerType(): void {
  hoverWorkbenchCard(
    '.react-flow__node[data-id="model-orders"] [data-slot="graph-node-column-piece"][data-column-name="customer"]'
  );
  cy.get('[role="tooltip"]').should('have.text', 'text');
}

function assertColumnMenuStaysOpenAndReopens(): void {
  modelCard()
    .find('[data-slot="graph-node-column-piece"][data-column-name="customer"]')
    .rightclick(20, 10);
  cy.get('[data-slot="graph-node-column-function-menu"]').should('be.visible');
  cy.wait(1500);
  cy.get('[data-slot="graph-node-column-function-menu"]').should('be.visible');
  cy.get('body').type('{esc}');
  cy.get('[data-slot="graph-node-column-function-menu"]').should('not.exist');
  modelCard()
    .find('[data-slot="graph-node-column-piece"][data-column-name="customer"]')
    .rightclick(20, 10);
  cy.get('[data-slot="graph-node-column-function-menu"]').should('be.visible');
}

describe('Canvas Model output toggle lifecycle', () => {
  for (const idLabels of [false, true]) {
    it(`summarizes both real graph relationships without property labels${idLabels ? ' or identity fallbacks' : ''}`, () => {
      cy.viewport(1366, 768);
      stubConnectedModel(true, idLabels);
      visitCanvas();
      openWorkbenchProperties('model-orders');
      cy.get('[data-slot="canvas-node-workbench-tab-inputs-outputs"]').click();
      assertRelationshipSummary(idLabels);
      cy.get('[data-slot="canvas-node-workbench-panel"]').screenshot(
        `model-relationship-summary${idLabels ? '-identity-fallback' : ''}`
      );
      cy.get('[data-slot="canvas-node-workbench-close"]').click();
      cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
    });
  }

  it('keeps six logical column disclosures compact and keyboard-accessible without writing', () => {
    cy.viewport(1440, 900);
    const document = stubConnectedModel(true);
    const technicalFieldIds = [...deriveSubstraitSchemas(document).index.fields.keys()];
    expect(technicalFieldIds, 'real canonical field identities cover the fixture').not.to.be.empty;
    visitCanvas();
    openWorkbenchProperties('model-orders');
    cy.get('[data-slot="canvas-node-workbench-tab-columns"]').click();
    assertModelColumnDisclosures(technicalFieldIds);
    cy.get('[data-slot="canvas-node-workbench-close"]').click();
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
  });

  function assertReopenedCustomerOutput(): void {
    revisitWorkbenchCanvas(visitCanvas);
    modelCard()
      .contains('[role="tab"]', /^Output/)
      .click();
    openModelColumns();
    modelColumnRow('customer').should('contain.text', 'NN');
    modelColumnRow('customer')
      .find('[data-slot="graph-node-column-piece"]')
      .should('have.attr', 'data-output', 'true');
    openWorkbenchProperties('model-orders');
    cy.get('[data-slot="canvas-node-workbench-tab-columns"]').click();
    cy.get('[data-slot="node-property-column-disclosure"]')
      .should('have.length', 1)
      .and('contain.text', 'customer');
    cy.get('[data-slot="canvas-node-workbench-tab-columns"]').should('contain.text', '1');
    cy.get('[data-slot="canvas-node-workbench-close"]').click();

    showCustomerType();
    assertColumnMenuStaysOpenAndReopens();
  }

  it('persists one selected inherited output without timed menu dismissal', () => {
    cy.viewport(1920, 1080);
    stubConnectedModel();
    visitCanvas();

    openModelColumns();
    showCustomerType();
    cy.get('[data-slot="tooltip-content"]')
      .should('be.visible')
      .invoke('outerWidth')
      .should('be.lessThan', 160);
    cy.screenshot('column-type-only', { capture: 'viewport' });
    openModelOutputs('model-orders');
    assertModelDraftIsDurable();
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
    expectOutput('customer', false);
    cy.get('[data-slot="relation-output-toggle"][data-field-name="customer"]').click();

    cy.wrap(null).should(() => {
      expect(semanticWrites('model-orders')).to.have.length(1);
      expect(savedOutputNames(0)).to.deep.equal(['customer']);
    });
    expectOutput('customer', true);
    expectOutput('order_id', false);
    expectOutput('amount', false);
    assertModelDraftIsDurable();

    assertReopenedCustomerOutput();
    revisitWorkbenchCanvas(visitCanvas);
    openModelColumns();

    modelCard()
      .find('[data-slot="graph-node-column-piece"][data-column-name="amount"]')
      .focus()
      .trigger('keydown', { key: 'ArrowUp', altKey: true })
      .trigger('keydown', { key: 'ArrowUp', altKey: true });
    modelCard()
      .find('[data-slot="graph-node-column-piece"]')
      .then(($columns) => {
        expect([...$columns].map((column) => column.dataset.columnName).slice(0, 3)).to.deep.equal([
          'order_id',
          'customer',
          'amount',
        ]);
      });
    cy.then(() => expect(semanticWrites('model-orders')).to.have.length(1));

    openModelOutputs('model-orders');
    expectOutput('customer', true);
    cy.get('[data-slot="relation-output-toggle"][data-field-name="customer"]').click();
    cy.wrap(null).should(() => {
      expect(semanticWrites('model-orders')).to.have.length(2);
      expect(savedOutputNames(1)).to.deep.equal([]);
    });
    expectOutput('customer', false);
    assertModelDraftIsDurable();

    revisitWorkbenchCanvas(visitCanvas);
    openModelOutputs('model-orders');
    expectOutput('customer', false);
    expectOutput('order_id', false);
    expectOutput('amount', false);
    cy.wrap(null).should(() => {
      expect(semanticWrites('model-orders')).to.have.length(2);
    });
  });
});
