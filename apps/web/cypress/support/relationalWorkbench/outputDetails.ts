/** Exercise the shared inspector, drawer and lineage against real rendered model cards. */
import { getE2eApiCalls } from '../e2eApiStub';

const card = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
const data = '[data-slot="canvas-operation-data-preview"]';
const inspector = '[data-slot="canvas-model-output-inspector"]';
const values = inspector + ' [data-slot="model-values"]';
const toggle = values + ' [data-slot="model-values-toggle"]';
const lineage = inspector + ' [data-slot="model-lineage-field"]';
const highlighted = '[data-lineage-active="true"][data-operator="read"]';

function checkLineage(): void {
  cy.get(lineage).should('be.visible').select(1);
  cy.get(highlighted).should('have.length', 1).and('be.visible');
  cy.get(inspector + ' [data-slot="model-lineage-follow"]').should('be.visible');
  cy.get(inspector + ' [data-slot="canvas-operation-sql-tab"]').click();
  cy.get(inspector + ' [data-slot="canvas-model-sql-output"]').should('be.visible');
  cy.get(highlighted).should('not.exist');
  cy.get(inspector + ' [data-slot="canvas-operation-output-tab"]').click();
  cy.get(highlighted).should('have.length', 1);
}

function checkInspectorSample(): void {
  cy.get(toggle).should('be.enabled').click();
  cy.get(values + ' table').should('contain.text', 'C-001');
  cy.get(data + ' table').should('contain.text', 'C-001');
  cy.get(toggle).click();
  cy.get(values + ' table').should('not.exist');
  cy.get(toggle).click();
  cy.get(values + ' table').should('contain.text', 'C-001');
  cy.get(values + ' [data-slot="canvas-model-preview"]').click();
}
function sampleRelationIds(): (string | null)[] {
  return getE2eApiCalls(/\/data-sample/, 'GET').map((call) =>
    call.url.searchParams.get('relationId')
  );
}

export function checkFinalOutputSelection(): void {
  const request = '[data-slot="canvas-operation-data-selection"]';
  const fetch = '[data-slot="canvas-relational-tree-node"][data-operator="fetch"]';
  cy.get(fetch).then(($root) => {
    const rootId = $root.attr('data-relation-id');
    expect(rootId, 'saved terminal relation').to.be.a('string').and.not.to.be.empty;
    const before = sampleRelationIds();
    expect(before).not.to.include(rootId);
    const terminal = '[data-slot="canvas-relational-tree-output-open"]';
    cy.get(card).click({ scrollBehavior: false });
    cy.press(Cypress.Keyboard.Keys.END);
    cy.get(terminal).should('be.focused');
    cy.get(data).should('contain.text', '#2');
    cy.get(terminal).click({ scrollBehavior: false });
    cy.get('[data-slot="canvas-model-output-inspector"]').should('be.visible');
    cy.get(data).should('not.exist');
    cy.get(request).should('have.attr', 'data-relation-id', rootId);
    cy.get(request).should('contain.text', '#1');
    cy.then(() => expect(sampleRelationIds()).to.deep.equal(before));
    checkLineage();
    cy.then(() => expect(sampleRelationIds()).to.deep.equal(before));
    checkInspectorSample();
    cy.wrap(null).should(() =>
      expect(sampleRelationIds()).to.deep.equal([...before, rootId, rootId])
    );
    cy.get(card).click({ scrollBehavior: false });
    cy.get(data).should('not.exist');
    cy.get(request).should('contain.text', '#2');
    cy.get('[data-slot="canvas-selected-operation-sample"]').click();
    cy.get(`${data} table`).should('contain.text', 'C-001');
    cy.then(() =>
      expect(sampleRelationIds()).to.deep.equal([...before, rootId, rootId, before[0]])
    );
  });
}
