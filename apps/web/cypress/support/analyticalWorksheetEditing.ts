/** Exercise the real read and edit surfaces without committing an edit to the protected model. */
import { form } from './relationalWorkbench/operatorEditor';

const inline = '[data-slot="canvas-relational-tree-inline-editor"]';
const node = '[data-slot="canvas-relational-tree-node"]';

function editOperation(): void {
  cy.get(inline + ' [data-slot="canvas-relational-edit"]')
    .should('be.enabled')
    .click();
  cy.get(form).should('be.visible');
}

function cancelEdit(): void {
  cy.contains(form + ' button', 'Cancel').click();
  cy.get(form).should('not.exist');
}

function selectedName(label: string, value: string): void {
  cy.contains(form + ' label', label)
    .find('select option:checked')
    .should('have.text', value);
}

export function inspectFilter(value: string): void {
  editOperation();
  selectedName('Field', 'puesto');
  cy.contains(form + ' label', 'Field')
    .find('select')
    .should('contain.text', 'neto_cent');
  cy.contains(form + ' label', 'Value')
    .find('input')
    .should('have.value', value);
  cancelEdit();
  cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
  cy.get('[data-slot="canvas-relational-tree-draft-viewport"]').should('not.exist');
}

function checkGrouping(): void {
  cy.get(node + '[data-operator="aggregate"]').click({ scrollBehavior: false });
  editOperation();
  selectedName('GROUP BY', 'order_line_number');
  selectedName('GROUP BY 2', 'subcategory_name');
  cy.contains(form + ' label', 'Aggregate function')
    .find('select')
    .should('have.value', 'sum');
  cy.contains(form + ' label', 'Measure field')
    .find('select option:checked')
    .should('contain.text', 'net_cents');
  cy.contains(form + ' label', 'Result name')
    .find('input')
    .should('have.value', 'importe');
  cy.get(form).screenshot('qa09-grouping', { overwrite: true });
  cancelEdit();
}

export function checkImportedRanking(): void {
  checkGrouping();
  cy.get(node + '[data-presentation="window"]').click({ scrollBehavior: false });
  cy.get(
    '[data-slot="canvas-transform-inspector"] [data-slot="canvas-operation-output-tab"]'
  ).click();
  cy.get('[data-slot="canvas-edit-window-output"]').should('be.visible').click();
  cy.contains(form + ' label', 'Window function')
    .find('select')
    .should('have.value', 'dense_rank');
  selectedName('PARTITION BY', 'linea');
  selectedName('ORDER BY', 'importe');
  cy.get(form).screenshot('qa09-window', { overwrite: true });
  cancelEdit();
}
