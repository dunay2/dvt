/** Editing a condition protects local predicates and persists their canonical source lineage. */
import {
  decodeDvtSubstraitSemanticDocument,
  type DvtSubstraitSemanticDraft,
} from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { CanvasRelationAnalysisSession } from '../../../src/app/views/canvas/canvasRelationAnalysisSession';
import {
  querySelectedJoin,
  type SelectedJoin,
} from '../../../src/app/views/canvas/canvasSelectedJoin';
import { authorFourSourceChain } from '../../support/relationalWorkbench/joinChain';
import { revealWorkbenchCard } from '../../support/relationalWorkbench/navigation';
import {
  semanticWrites,
  semanticDocumentFromWrite,
} from '../../support/relationalWorkbench/persistence';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

const cards = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
const editor = '[data-slot="dvt-substrait-join-predicate-editors"]:visible';

function discardStagedComparator(): void {
  cy.get(cards).first().as('editedJoin');
  revealWorkbenchCard('@editedJoin');
  cy.get('@editedJoin').click();
  cy.get('[data-slot="canvas-relational-tree-inline-editor"]:visible').should('be.visible');
  cy.then(() => expect(semanticWrites('join-transform')).to.have.length(1));
  cy.get('[data-slot="canvas-relational-edit"]:visible').click();
  cy.get(`${editor} [data-slot="join-condition-edit"]`).first().click();
  cy.get(editor).should('have.length', 1).and('contain.text', 'tickets');
  cy.get(`${editor} [data-slot="join-condition-comparator"]`).select('not_equal');
  cy.get('[data-slot="canvas-model-actions"] [role="status"]').should('be.visible');
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.disabled');
  cy.get(`${editor} [data-slot="join-condition-comparator"]`).should('have.value', 'not_equal');
  cy.get(cards).last().as('otherJoin');
  revealWorkbenchCard('@otherJoin');
  cy.get('@otherJoin').click();
  cy.get('[role="alertdialog"]').should('be.visible');
  cy.contains('[role="alertdialog"] button', 'Seguir editando').click();
  cy.get('[role="alertdialog"]').should('not.exist');
  cy.get('[data-slot="canvas-operation-properties-tab"]:visible').should(
    'have.attr',
    'aria-selected',
    'true'
  );
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.disabled');
  cy.get(`${editor} [data-slot="join-condition-comparator"]`).should('have.value', 'not_equal');
  revealWorkbenchCard('@otherJoin');
  cy.get('@otherJoin').click();
  cy.get('[role="alertdialog"] [data-slot="canvas-draft-discard"]').click();
  cy.get('[role="alertdialog"]').should('not.exist');
  cy.get(`${editor} [data-slot="join-condition-comparator"]`).should('not.exist');
  cy.then(() => expect(semanticWrites('join-transform')).to.have.length(1));
}

function saveEditedComparator(): void {
  revealWorkbenchCard('@editedJoin');
  cy.get('@editedJoin').click();
  cy.get('[data-slot="canvas-relational-edit"]:visible').click();
  cy.get(`${editor} [data-slot="join-condition-edit"]`).first().click();
  cy.get(`${editor} [data-slot="join-condition-comparator"]`)
    .should('have.value', 'equal')
    .select('not_equal');
  cy.get(`${editor} [aria-label^="A�adir funci�n"]`).should('not.exist');
  cy.get(`${editor} [data-slot="semantic-operand-function-tree"]`).should('not.exist');
  cy.get('[data-slot="canvas-operation-tree-tab"]:visible').click();
  cy.get('[data-slot="canvas-relational-expression-tree"]:visible')
    .should('contain.text', 'NOT_EQUAL')
    .and('contain.text', 'FIELD');
  cy.get('[data-slot="canvas-operation-properties-tab"]:visible').click();
  cy.get(`${editor} [data-slot="join-condition-save"]`).click();
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled');
  cy.then(() => expect(semanticWrites('join-transform')).to.have.length(1));
  cy.get('[data-slot="canvas-relational-tree-apply"]').click();
  cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(2));
  cy.get(`${editor} [data-slot="join-condition-comparator"]`).should('not.exist');
  cy.get('[data-slot="canvas-relational-tree-inline-editor"]:visible').should('contain.text', '!=');
}

function assertCustomerIdLineage(join: SelectedJoin, document: DvtSubstraitSemanticDraft): void {
  const condition = join.conditions![0]!;
  if (condition.kind === 'group' || condition.left.kind !== 'field')
    throw new Error('Expected the selected produced field without a JOIN-side calculation');
  const fieldId = condition.left.sourceFieldId;
  const input = join.inputs[0]!;
  const field = input.bindings.find((binding) => binding.fieldId === fieldId)!;
  const physicalIds = input.fields[field.outputOrdinal]!.sourceFieldIds;
  const physical = document.sidecar.fields.filter((binding) =>
    physicalIds.includes(binding.fieldId)
  );
  expect(
    physical.some(
      (binding) =>
        binding.displayName === 'customer_id' &&
        document.sidecar.relations.find((relation) => relation.relationId === binding.relationId)
          ?.sourceRef?.sourceObjectId === 'relation/dvt/public/customers'
    )
  ).to.equal(true);
}

function assertPersistedJoinSource(): void {
  cy.then(async () => {
    const document = decodeDvtSubstraitSemanticDocument(
      semanticDocumentFromWrite(semanticWrites('join-transform').at(-1)!)
    );
    const session = new CanvasRelationAnalysisSession('reopened');
    session.receive(document);
    try {
      const joins = document.sidecar.relations
        .filter(
          (binding) =>
            session.locate(binding.relationId, session.revision).relation.relType.case === 'join'
        )
        .sort((left, right) => left.relAnchor - right.relAnchor);
      expect(joins).to.have.length(3);
      const selected = await Promise.all(
        joins.map((join) => querySelectedJoin(session, join.relationId, session.revision))
      );
      expect(
        selected.map((join) => {
          const condition = join.conditions?.[0];
          return condition?.kind === 'group' ? undefined : condition?.operator;
        })
      ).to.deep.equal(['equal', 'equal', 'not_equal']);
      assertCustomerIdLineage(selected[2]!, document);
    } finally {
      session.dispose();
    }
  });
}

describe('Workbench predicates', () => {
  it('opens properties, protects a pending edit and saves a field comparison with source lineage', () => {
    stubWorkbenchScenario('pending-chain');
    authorFourSourceChain();
    cy.get('[data-slot="canvas-relational-tree-apply"]').click();
    cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(1));
    discardStagedComparator();
    saveEditedComparator();
    assertPersistedJoinSource();
  });
});
