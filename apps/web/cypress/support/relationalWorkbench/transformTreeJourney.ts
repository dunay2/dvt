/** Exercise producer mapping, cancelled field drags and explicit definition removal. */
import { editWorkbenchInspector, revealWorkbenchCard } from './navigation';
import { dragWorkbenchField, findBackgroundPoint } from './pointer';
import {
  applyRemoval,
  projectCard as card,
  reopenProjection,
  transformInspector as inspector,
} from './transformProjectionPersistence';

const selectedFields = '[data-kind="field"][data-field-selection="output"]';

function expandRelation(selector: string): void {
  cy.get(selector)
    .closest('li')
    .find('[data-slot="canvas-relational-node-expand"]')
    .then(($button) => {
      if ($button.attr('aria-expanded') !== 'true') cy.wrap($button).click();
    });
}

function restoreProducerOutput(): void {
  let beforeMapping = 0;
  cy.get(card)
    .closest('li')
    .find(selectedFields)
    .then(($fields) => {
      beforeMapping = $fields.length;
    });
  expandRelation('[data-operator="join"]');
  cy.window().then((window) => {
    const dataTransfer = new window.DataTransfer();
    cy.get('[data-operator="join"]')
      .closest('li')
      .find(selectedFields)
      .first()
      .as('mappedProducerField', { type: 'static' })
      .trigger('dragstart', { dataTransfer });
    cy.get(card)
      .closest('li')
      .find('[data-slot="canvas-relational-card-detail"]')
      .should('have.length', 1)
      .as('projectionDetail');
    // The drop token is passive. Its enclosing detail is the keyboard reveal target.
    revealWorkbenchCard('@projectionDetail');
    cy.get('@projectionDetail')
      .find('[data-field-target][data-kind="relation"]')
      .first()
      .trigger('dragover', { dataTransfer })
      .trigger('drop', { dataTransfer });
  });
  cy.get(card)
    .closest('li')
    .find(selectedFields)
    .should(($fields) => expect($fields).to.have.length(beforeMapping + 1));
}

function assertRejectedDropsKeepSelection(): void {
  // Cancelled and incompatible drops retain the selected expression.
  const join = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
  cy.get(card)
    .closest('li')
    .find('[data-field-selection="output"]')
    .contains('total')
    .closest('[data-slot="canvas-relational-expression-node"]')
    .should('have.attr', 'role', 'button')
    .as('totalToken');
  cy.window().then((window) => {
    const dataTransfer = new window.DataTransfer();
    revealWorkbenchCard('@totalToken');
    cy.get('@totalToken').trigger('dragstart', { dataTransfer });
    revealWorkbenchCard(join);
    cy.get(join).trigger('drop', { dataTransfer });
    revealWorkbenchCard('@totalToken');
    cy.get('@totalToken').trigger('dragend', { dataTransfer }).should('exist');
  });
  cy.window().then((window) => {
    const dataTransfer = new window.DataTransfer();
    cy.get('@totalToken')
      .trigger('dragstart', { dataTransfer })
      .trigger('keydown', { key: 'Escape' })
      .trigger('dragend', { dataTransfer });
    cy.get('@totalToken').should('exist');
  });
}

function removeTotalOnBackground(): void {
  // Explicit background drop removes exactly this expression; Apply/reopen proves persistence.
  const viewport =
    '[data-slot="canvas-relational-tree-viewport"], [data-slot="canvas-relational-tree-draft-viewport"]';
  revealWorkbenchCard('@totalToken');
  cy.get(viewport).then(($viewport) => {
    const surface = $viewport[0]!;
    const background = findBackgroundPoint(surface);
    const { width, height } = surface.getBoundingClientRect();
    dragWorkbenchField('@totalToken', viewport, {
      x: background.x * width,
      y: background.y * height,
    });
  });
  cy.get(card)
    .closest('li')
    .find('[data-field-selection="output"]')
    .should('not.contain.text', 'total');
  cy.get(card)
    .closest('li')
    .find('[data-slot="canvas-relational-expression-remove"]')
    .should('have.length', 3);
}

function assertMappedOutputIncluded(): void {
  editWorkbenchInspector(inspector);
  cy.get(inspector).find('[data-slot="canvas-operation-output-tab"]').click();
  cy.get('@mappedProducerField').then(($field) => {
    const name = $field.attr('title')!;
    cy.get(inspector)
      .find('[data-slot="relation-output-toggle"]')
      .should(($fields) => {
        expect($fields.filter((_, field) => field.dataset.fieldName === name)).to.have.attr(
          'data-included',
          'true'
        );
      });
  });
}

function toggleCalculatedOutput(): void {
  // Reproduce the reported TRIM: exclude its output, then delete its complete definition.
  expandRelation(card);
  cy.get(inspector)
    .find('[data-slot="relation-output-toggle"][data-field-name="CAMPO_PRUEBA"]')
    .click()
    .should('have.attr', 'data-included', 'false');
  // An excluded calculated result must remain recognizable, not just expression_N.
  cy.get(inspector)
    .find('[data-slot="relation-output-toggle"][data-included="false"]')
    .filter('[data-field-name="CAMPO_PRUEBA"]')
    .as('calculatedOutput', { type: 'static' })
    .closest('[data-slot="relation-output-field"]')
    .find('input')
    .should('have.value', 'CAMPO_PRUEBA');
  cy.get('@calculatedOutput')
    .closest('[data-slot="relation-output-field"]')
    .find('[data-slot="relation-output-expression"]')
    .should(($expression) => expect($expression.text()).to.match(/^TRIM\(.+\)$/));
  cy.get('@calculatedOutput').click().should('have.attr', 'data-included', 'true');
  cy.get('@calculatedOutput')
    .closest('[data-slot="relation-output-field"]')
    .find('[data-slot="relation-output-expression"]')
    .should(($expression) => expect($expression.text()).to.match(/^TRIM\(.+\)$/));
  cy.screenshot('transform-recognizable-calculated-output');
  cy.get('@calculatedOutput').click().should('have.attr', 'data-included', 'false');
}

function deleteTrimDefinition(): void {
  const tree = '[data-operator="project"]';
  let retainedOutputIds: string[] = [];
  cy.get(tree)
    .closest('li')
    .find(selectedFields)
    .then(($fields) => {
      retainedOutputIds = [...$fields].map((field) => field.dataset.fieldId!);
    });
  cy.get(tree)
    .closest('li')
    .find('[data-kind="expression"]')
    .contains('TRIM')
    .closest('[data-slot="canvas-relational-expression-node"]')
    .should(($token) => expect($token).not.to.have.attr('data-field-id'))
    .parent()
    .find('[data-slot="canvas-relational-expression-remove"]')
    .should('be.enabled')
    .as('removeTrim');
  revealWorkbenchCard('@removeTrim');
  cy.get('@removeTrim').click();
  cy.get(tree)
    .closest('li')
    .find('[data-slot="canvas-relational-card-detail"]')
    .should('not.contain.text', 'TRIM');
  cy.get(tree)
    .closest('li')
    .find(selectedFields)
    .should(($fields) => {
      expect([...$fields].map((field) => field.dataset.fieldId)).to.deep.equal(retainedOutputIds);
    });
}

export function exerciseTransformTreeSelection(): void {
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').click();
  cy.get('[data-slot="canvas-derived-output-trigger"]').should('not.exist');
  cy.get(card).click();
  expandRelation(card);
  restoreProducerOutput();
  assertRejectedDropsKeepSelection();
  removeTotalOnBackground();
  applyRemoval(3, () => {
    cy.get(card).click();
    cy.get(inspector)
      .find('[data-slot="relation-output-field"]')
      .should('not.contain.text', 'total');
    cy.get(inspector)
      .find('[data-slot="canvas-relational-edit"]')
      .should('have.attr', 'aria-pressed', 'false');
  });
  reopenProjection('total', 3);
  cy.screenshot('transform-tree-field-selection');
  assertMappedOutputIncluded();
  toggleCalculatedOutput();
  deleteTrimDefinition();
  applyRemoval(2);
  reopenProjection('CAMPO_PRUEBA', 2);
  expandRelation(card);
  cy.get(card)
    .closest('li')
    .find('[data-slot="canvas-relational-card-detail"]')
    .should('not.contain.text', 'TRIM');
  cy.screenshot('transform-trim-definition-removed');
}
