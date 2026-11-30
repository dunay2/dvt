/**
 * Owned concern: preserve field lifecycle evidence for binary and composed Model outputs.
 * @baseline GH-3578: current controls retain selection, focus, order and disconnection coverage.
 * @decision Reuse one inspector journey for two and three canonical source operands.
 * @consequence Reload must preserve outputs without rewriting operands or predicates.
 * @version 1.0.0
 */
import { API_ACKNOWLEDGEMENT_TIMEOUT_MS } from '../../support/apiAcknowledgement';
import { getE2eApiCalls, installE2eApiFetchStub } from '../../support/e2eApiStub';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import { proveCardOutputControls } from '../../support/relationalWorkbench/cardOutputControls';
import { proveEmptyJoinOutput } from '../../support/relationalWorkbench/emptyOutputs';
import { prepareFieldSelection } from '../../support/relationalWorkbench/fieldSelection';
import {
  assertRecoveredSourceWrite,
  stubLegacySourceRecovery,
} from '../../support/relationalWorkbench/legacySourceRecovery';
import {
  openWorkbenchModel,
  visitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { savedOutputs } from '../../support/relationalWorkbench/savedOutputs';

const rows = '[data-slot="source-occurrence-outputs"]:visible';
const country = `${rows} [data-field-name="country"]`;
const selectedOnly = '[role="checkbox"][aria-label="Selected fields only"]:visible';

function openClientFieldEditor(): void {
  cy.get(`${rows} button`).should('not.exist');
  cy.get('[data-canvas-inspector="true"]:visible [data-slot="canvas-relational-edit"]')
    .should('have.text', 'Edit')
    .click();
  cy.get(selectedOnly).should('have.attr', 'aria-checked', 'false');
  cy.get(`${rows} [data-slot="source-occurrence-output-field"]`).should('have.length', 2);
}
function assertNoGraphWrites(): void {
  cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
}
function restoreClientCountry(clientCard: string): void {
  cy.get(country)
    .should('have.attr', 'data-included', 'false')
    .and('not.be.disabled')
    .focus()
    .then(($button) => {
      const button = $button[0]!;
      const row = button.closest('[data-slot="source-occurrence-output-field"]')!;
      const scroller = button.closest('[data-value="output"]')!;
      const card = button.ownerDocument.querySelector(clientCard)!;
      const box = card.getBoundingClientRect();
      const scroll = [scroller.scrollLeft, scroller.scrollTop];
      cy.wrap($button).click();
      cy.get(country)
        .should('have.attr', 'data-included', 'true')
        .and('be.focused')
        .should(($current) => {
          expect($current[0], 'same inclusion control').to.equal(button);
          expect(
            $current[0]!.closest('[data-slot="source-occurrence-output-field"]'),
            'same field row'
          ).to.equal(row);
          expect(
            [scroller.scrollLeft, scroller.scrollTop],
            'Output scroll stays put'
          ).to.deep.equal(scroll);
          const next = button.ownerDocument.querySelector(clientCard)!.getBoundingClientRect();
          for (const dimension of ['left', 'top', 'width', 'height'] as const)
            expect(next[dimension], `Source card ${dimension}`).to.be.closeTo(box[dimension], 0.5);
        });
    });
  cy.get(`${rows} [data-slot="source-occurrence-output-field"]`).should('have.length', 2);
  assertNoGraphWrites();
}

describe('Canvas field lifecycle', () => {
  it('recovers one published Source field through its own Edit and atomically saves Input and Output', () => {
    const seed = stubLegacySourceRecovery();
    const clientRead = seed.reads.find((entry) => entry.binding.displayName === 'client')!;
    const ordersRead = seed.reads.find((entry) => entry.binding.displayName === 'orders')!;
    const clientCard = `[data-slot="canvas-relational-tree-node"][data-relation-id="${clientRead.binding.relationId}"]`;
    const ordersCard = `[data-slot="canvas-relational-tree-node"][data-relation-id="${ordersRead.binding.relationId}"]`;
    cy.viewport(1440, 900);
    visitWorkbenchCanvas();
    openWorkbenchModel();
    // A transaction opened elsewhere must not put a newly selected Source in local Edit.
    cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').click();
    cy.get('[data-slot="canvas-relational-edit"]').click();
    cy.get(clientCard).click();
    cy.get(rows).should('contain.text', 'client_id').and('not.contain.text', 'country');
    openClientFieldEditor();
    cy.get(country).should('have.attr', 'data-included', 'false');
    cy.get(selectedOnly).click().should('have.attr', 'aria-checked', 'true');
    cy.get(country).should('not.exist');
    cy.get(selectedOnly).click().should('have.attr', 'aria-checked', 'false');
    restoreClientCountry(clientCard);
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get(clientCard).click();
    cy.get(rows).should('not.contain.text', 'country');
    assertNoGraphWrites();
    openClientFieldEditor();
    restoreClientCountry(clientCard);
    cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
    assertRecoveredSourceWrite(seed);
    assertModelDraftIsDurable();
    cy.get('[data-slot="canvas-model-tab-close"]').click();
    visitWorkbenchCanvas();
    openWorkbenchModel();
    cy.get(clientCard).click();
    cy.get(rows).should('contain.text', 'country');
    cy.get(`${rows} button`).should('not.exist');
    cy.get(ordersCard).click();
    cy.get(rows).should('not.contain.text', 'customer');
    cy.get('[data-canvas-inspector="true"]:visible [data-slot="canvas-relational-edit"]').click();
    cy.get(`${rows} [data-field-name="customer"]`).should('have.attr', 'data-included', 'false');
    cy.then(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(1);
      expect(getE2eApiCalls(/data-sample/, 'GET')).to.have.length(0);
      expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
    });
  });

  for (const sourceCount of [2, 3] as const) {
    it(`selects a Source occurrence contribution to Output with ${sourceCount} inputs and reload`, () => {
      prepareFieldSelection(sourceCount);
      openWorkbenchModel('join-transform');
      const source = '[data-slot="canvas-relational-tree-node"][data-operator="read"]';
      const rows = '[data-slot="source-occurrence-outputs"]';
      const toggle = `${rows} [data-field-name="name"]`;
      let excluded: ReturnType<typeof savedOutputs>;
      cy.get(source).first().click();
      cy.get(`${rows} [data-slot="source-occurrence-output-field"]`).should('contain.text', 'name');
      cy.get(`${rows} button`).should('not.exist');
      cy.get('[data-slot="canvas-relational-edit"]').should('have.text', 'Edit').click();
      cy.get(toggle).should('have.attr', 'data-included', 'true').focus().click();
      cy.get(toggle).should('have.attr', 'data-included', 'false').and('be.focused');
      cy.get(`${rows} [role="checkbox"]`).should('not.exist');
      cy.get(toggle).should('have.attr', 'data-included', 'false');
      cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
      cy.get(`${rows} [data-slot="source-occurrence-output-field"]`).should('contain.text', 'name');
      cy.get(`${rows} button`).should('not.exist');
      cy.get('[data-slot="canvas-relational-edit"]').should('have.text', 'Edit').click();
      cy.get(toggle).should('have.attr', 'data-included', 'true').click();
      cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
      cy.get(`${rows} [data-slot="source-occurrence-output-field"]`).should(
        'not.contain.text',
        'name'
      );
      cy.get(`${rows} button`).should('not.exist');
      cy.wrap(null, { timeout: API_ACKNOWLEDGEMENT_TIMEOUT_MS }).should(() => {
        excluded = savedOutputs();
        expect(excluded.operands).to.have.length(sourceCount);
        expect(excluded.outputs.some((field) => field.displayName === 'name')).to.equal(false);
      });
      assertModelDraftIsDurable();
      cy.on('window:before:load', installE2eApiFetchStub);
      cy.reload();
      openWorkbenchModel('join-transform');
      cy.get(source).first().click();
      cy.get(`${rows} button`).should('not.exist');
      cy.get('[data-slot="canvas-relational-edit"]').should('have.text', 'Edit').click();
      cy.get(toggle).should('have.attr', 'data-included', 'false').click();
      cy.get(toggle).should('have.attr', 'data-included', 'true');
      cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
      cy.get(`${rows} [data-slot="source-occurrence-output-field"]`).should('contain.text', 'name');
      cy.get(`${rows} button`).should('not.exist');
      cy.wrap(null, { timeout: API_ACKNOWLEDGEMENT_TIMEOUT_MS }).should(() => {
        const restored = savedOutputs();
        expect(restored.outputs).to.have.length(excluded.outputs.length + 1);
        expect(restored.outputs.map((field) => field.displayName)).to.include('name');
        expect(restored.operands).to.deep.equal(excluded.operands);
        expect(restored.predicates).to.deep.equal(excluded.predicates);
      });
      assertModelDraftIsDurable();
      cy.get('[data-slot="canvas-relational-collapse"]').should('be.visible').click();
      cy.get(rows).should('not.exist');
      cy.get('[data-slot="canvas-relational-tree-output-open"]').click();
      cy.get(
        '[data-slot="canvas-model-output-inspector"] [data-slot="canvas-operation-output-tab"]'
      ).click();
      cy.get('[data-slot="canvas-model-output-inspector"] [data-slot="canvas-relational-edit"]')
        .should('have.text', 'Edit')
        .click();
      cy.get('[data-slot="relation-output-toggle"][data-field-name="name"]').should(
        'have.attr',
        'data-included',
        'true'
      );
      cy.screenshot(`source-occurrence-output-${sourceCount}-inputs`);
    });
    it(`preserves focus, output selection, ordering and reload with ${sourceCount} inputs`, () => {
      prepareFieldSelection(sourceCount);
      proveCardOutputControls(sourceCount);
    });
    it(`clears all outputs with ${sourceCount} inputs, disconnected sources and reload`, () => {
      prepareFieldSelection(sourceCount);
      proveEmptyJoinOutput(sourceCount);
    });
  }
});
