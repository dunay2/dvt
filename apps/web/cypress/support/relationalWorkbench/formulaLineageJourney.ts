/**
 * Owned concern: share formula authoring and lineage inspection gestures across transports.
 * @baseline GH-3578: Monaco's presence alone does not prove its mounted editable model.
 * @decision Wait for enabled editor tools, focus its surface and verify rendered input.
 * @consequence Controlled and LIVE proofs exercise the same formula without semantic injection.
 * @version 1.0.0
 */
import { assertModelDraftIsDurable } from '../modelPersistence';

import { editWorkbenchInspector, openWorkbenchModel } from './navigation';

export function authorLineageFormula(nodeId: string, formula: string): void {
  openWorkbenchModel(nodeId);
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="project"]').click();
  editWorkbenchInspector('[data-slot="canvas-transform-inspector"]');
  cy.get(
    '[data-slot="canvas-transform-inspector"] [data-slot="canvas-derived-output-trigger"]'
  ).click();
  cy.get('[data-slot="canvas-derived-output-form"]').within(() => {
    cy.get('input[name="alias"]').type('preferred_name');
    cy.get('.formula-tools button').first().should('be.enabled');
    cy.get('[data-slot="formula-editor"] .view-lines').scrollIntoView().click();
    // Monaco's keyboard target is covered by its rendered code layer.
    cy.get('[data-slot="formula-editor"] .monaco-editor textarea').type(formula, { force: true });
    cy.get('[data-slot="formula-editor"] .view-lines').should(($lines) => {
      expect($lines.text().replace(/\u00a0/g, ' '), 'authored formula').to.equal(formula);
    });
    cy.get('.formula-result').should('contain.text', 'COALESCE').and('contain.text', 'TRIM');
    cy.get('button[type="submit"]').should('be.enabled').click();
  });
  cy.get('[data-slot="canvas-derived-output-form"]').should('not.exist');
  assertModelDraftIsDurable();
}

export function inspectLineageOutput(nodeId: string, expression: string): void {
  const card = `.react-flow__node[data-id="${nodeId}"]`;
  cy.get(card).contains('[role="tab"]', 'Output').click();
  cy.get(card)
    .find('[data-slot="graph-node-column-toggle"]')
    .then(($toggle) => {
      if ($toggle.attr('aria-expanded') !== 'true') cy.wrap($toggle).click();
    });
  cy.get('.react-flow__controls-fitview').click();
  cy.get(
    `${card} [data-slot="graph-node-column-piece"][data-column-name="preferred_name"]`
  ).click();
  cy.get('[data-slot="canvas-contextual-workbench"]').should('contain.text', expression);
  cy.get(
    '[data-slot="canvas-contextual-workbench"] [data-slot="canvas-relational-expression-node"]'
  ).should('have.length', 4);
}
