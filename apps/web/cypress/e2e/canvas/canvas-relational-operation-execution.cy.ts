/** Own the real card gesture boundary: Properties on click, data only on explicit Play. */
import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { getE2eApiCalls, stubE2eJsonApi } from '../../support/e2eApiStub';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import {
  openWorkbenchModel,
  revisitWorkbenchCanvas,
  visitWorkbenchCanvas,
  connectWorkbenchProducer,
  dragWorkbenchSource,
  stageWorkbenchUnary,
} from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';
import {
  semanticWrites,
  semanticDocumentFromWrite,
  savedJoin,
  stubSavedWorkbenchSample,
} from '../../support/relationalWorkbench/persistence';
import { hoverWorkbenchCard } from '../../support/relationalWorkbench/pointer';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

const card = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
const properties = '[data-slot="canvas-relational-tree-inline-editor"]:visible';
const data = '[data-slot="canvas-operation-data-preview"]';

function sampleRelationIds(): (string | null)[] {
  return getE2eApiCalls(/\/data-sample/, 'GET').map((call) =>
    call.url.searchParams.get('relationId')
  );
}

function checkFinalOutputSelection(): void {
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
    cy.get('[data-slot="canvas-selected-operation-sample"]').click();
    cy.get(`${data} table`).should('contain.text', 'C-001');
    cy.get(`${data} [data-slot="canvas-model-preview"]`).click();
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

function stubOperationCardScenario(): ReturnType<typeof stubWorkbenchScenario> {
  const draft = stubWorkbenchScenario('saved-join');
  // Register before the first visit so an accidental run is observable across every gesture.
  stubE2eJsonApi('POST', '/runs/start', {}, { statusCode: 409 });
  return draft;
}

describe('Internal operation card execution', () => {
  it('explains an unsupported PostgreSQL FULL JOIN from the selected card preview', () => {
    stubOperationCardScenario();
    stubE2eJsonApi(
      'GET',
      /\/data-sample$/,
      {
        error: {
          type: 'unprocessable_entity',
          reason: 'transform_data_sample_full_join_predicate_unsupported',
          details: { sqlState: '0A000' },
        },
      },
      { statusCode: 422 }
    );
    cy.viewport(1280, 800);
    visitWorkbenchCanvas('es');
    openWorkbenchModel();
    cy.get(card).rightclick();
    cy.get('[data-slot="canvas-relational-execute-operation"]').click();
    cy.get(`${data} [role="alert"]`)
      .should('contain.text', 'FULL OUTER JOIN (0A000)')
      .and('contain.text', 'igualdad compatible');
    cy.get(`${data} table`).should('not.exist');
  });

  it('explains why a saved detached operation cannot preview without changing the output', () => {
    stubOperationCardScenario();
    stubE2eJsonApi('GET', /\/data-sample$/, {}, { statusCode: 409 });
    cy.viewport(1440, 900);
    visitWorkbenchCanvas();
    openWorkbenchModel();
    dragWorkbenchSource('customers');
    stageWorkbenchUnary({
      operation: 'fetch',
      producer: '[data-pending="true"][data-operator="read"]',
    });
    cy.get('[data-slot="canvas-staged-operation-inspector"] button[type="submit"]').click();
    cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
    assertModelDraftIsDurable();
    cy.wrap(null).should(() => expect(semanticWrites('join-transform')).not.to.have.length(0));
    cy.get('[data-slot="canvas-model-tab-close"]').click();
    revisitWorkbenchCanvas();
    openWorkbenchModel();
    const detached = '[data-slot="canvas-relational-tree-node"][data-operator="fetch"]';
    hoverWorkbenchCard(detached);
    cy.get(detached)
      .closest('li')
      .within(() => {
        cy.get('[data-slot="canvas-node-execute"]').should('be.disabled');
        cy.get('[data-slot="canvas-operation-preview-reason"]')
          .should('be.visible')
          .and('contain.text', 'not part of the model’s output plan');
      });
    cy.get(detached).rightclick();
    cy.get('[data-slot="canvas-relational-execute-operation"]').should(
      'have.attr',
      'data-disabled'
    );
    cy.get('body').type('{esc}');
    cy.get(card).closest('li').find('[data-slot="canvas-node-execute"]').should('be.enabled');
    cy.get(detached)
      .invoke('attr', 'data-relation-id')
      .then((relationId) => {
        const write = semanticWrites('join-transform').at(-1);
        if (write === undefined) throw new Error('The saved semantic document is unavailable.');
        const document = decodeDvtSubstraitSemanticDocument(semanticDocumentFromWrite(write));
        expect(
          document.sidecar.relations.some((relation) => relation.relationId === relationId)
        ).to.equal(false);
        expect(getE2eApiCalls(/\/data-sample/, 'GET')).to.have.length(0);
        expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
      });
  });
  for (const wrapped of [false, true]) {
    it(`opens JOIN properties and explicitly retrieves its own rows (wrapped: ${wrapped})`, () => {
      const draft = stubOperationCardScenario();
      const original = decodeDvtSubstraitSemanticDocument(
        (
          draft.nodes.find((node) => node.id === 'join-transform')!.metadata!
            .transformAuthoring as {
            semanticDocument: unknown;
          }
        ).semanticDocument
      );
      const { id: rootId, outputs: originalOutputs, structure } = savedJoin(original);
      stubSavedWorkbenchSample();
      cy.viewport(1440, 900);
      visitWorkbenchCanvas();
      openWorkbenchModel();
      assertModelDraftIsDurable();
      cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
      if (wrapped) {
        cy.get(card).closest('li').as('joinInput');
        workbenchOperation('fetch').click();
        cy.get('[data-pending-operation="true"]').last().as('fetch', { type: 'static' });
        cy.get('[data-slot="canvas-relational-output-input-port"]').focus().trigger('keydown', {
          eventConstructor: 'KeyboardEvent',
          key: 'Delete',
        });
        cy.get('[data-slot="canvas-relational-output-input-port"]').should(
          'not.have.attr',
          'data-connected'
        );
        connectWorkbenchProducer({ producer: '@joinInput', consumer: '@fetch' });
        cy.get('[data-slot="canvas-staged-operation-inspector"] button[type="submit"]').click();
        connectWorkbenchProducer({
          producer: '@fetch',
          consumer: '[data-slot="canvas-relational-output-input-port"]',
          port: null,
        });
        cy.get('[data-slot="canvas-relational-tree-apply"]').click();
        assertModelDraftIsDurable();
      }
      let relationId = '';
      let writeCount = 0;
      cy.then(() => {
        writeCount = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
      });
      cy.get(card)
        .invoke('attr', 'data-relation-id')
        .then((id) => {
          relationId = id!;
          expect(relationId).to.equal(rootId);
        });
      cy.get(card).click();
      cy.get(`${properties} [data-slot="canvas-operation-properties-tab"]`).should(
        'have.attr',
        'data-state',
        'active'
      );
      cy.get(properties).should('not.have.descendants', 'input, select, textarea');
      cy.get(`${properties} [data-slot="canvas-relational-edit"]`)
        .should('be.visible')
        .and('have.attr', 'aria-pressed', 'false');
      cy.get(`${properties} [data-slot="semantic-workbench-join-condition-row"]`).should(
        'be.visible'
      );
      const output = `${properties} [role="tabpanel"][data-value="output"][data-state="active"]`;
      cy.get(`${properties} [data-slot="canvas-operation-output-tab"]`)
        .click()
        .should('have.attr', 'aria-selected', 'true');
      cy.get(output)
        .should('be.visible')
        .and('not.have.descendants', 'input, select, textarea, button, [draggable="true"]');
      cy.get(`${output} [data-slot="canvas-relation-fields"] [data-field-id]`).should((rows) => {
        expect([...rows].map((row) => row.getAttribute('data-field-id'))).to.deep.equal(
          originalOutputs.map((field) => field.fieldId)
        );
        expect([...rows].map((row) => row.querySelector('dt')?.textContent)).to.deep.equal(
          originalOutputs.map((field) => field.displayName)
        );
      });
      cy.then(() => {
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writeCount);
        expect(getE2eApiCalls(/\/data-sample/, 'GET')).to.have.length(0);
        expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
      });
      cy.get(properties)
        .should('have.length', 1)
        .find('[data-slot="canvas-relational-edit"]')
        .should('have.length', 1)
        .and('have.attr', 'aria-pressed', 'false')
        .and('be.visible')
        .and('be.enabled')
        .click();
      cy.get(`${properties} [data-slot="canvas-operation-output-tab"]`).should(
        'have.attr',
        'aria-selected',
        'true'
      );
      const selectedRows = `${output} [data-slot="relation-output-field"]:has([data-slot="relation-output-toggle"][data-included="true"])`;
      cy.get(selectedRows).then((fields) => {
        const ids = [...fields].map((field) => field.getAttribute('data-field-id'));
        expect(ids).to.deep.equal(originalOutputs.map((field) => field.fieldId));
        const expected = [ids[1], ids[0], ...ids.slice(2)];
        cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.visible');
        cy.get(selectedRows)
          .first()
          .should('have.attr', 'draggable', 'true')
          .focus()
          .then(($row) => {
            const row = $row[0]!;
            const event = new row.ownerDocument.defaultView!.KeyboardEvent('keydown', {
              key: 'ArrowDown',
              code: 'ArrowDown',
              altKey: true,
              bubbles: true,
              cancelable: true,
            });
            row.dispatchEvent(event);
            expect(event.defaultPrevented, 'output reorder handles Alt+ArrowDown').to.equal(true);
          });
        cy.get(selectedRows).should((ordered) => {
          expect([...ordered].map((field) => field.getAttribute('data-field-id'))).to.deep.equal(
            expected
          );
        });
        cy.then(() =>
          expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writeCount)
        );
        cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
        assertModelDraftIsDurable();
        cy.wrap(null).should(() =>
          expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writeCount + 1)
        );
        cy.wrap(null).should(() => {
          const document = decodeDvtSubstraitSemanticDocument(
            semanticDocumentFromWrite(semanticWrites('join-transform').at(-1)!)
          );
          const saved = savedJoin(document, relationId);
          expect(saved.outputs.map((field) => field.fieldId)).to.deep.equal(expected);
          expect(saved.structure).to.deep.equal(structure);
        });
        cy.get(`${properties} [data-slot="canvas-relational-edit"]`).should(
          'have.attr',
          'aria-pressed',
          'false'
        );
        cy.get(output).should(
          'not.have.descendants',
          'input, select, textarea, button, [draggable="true"]'
        );
        cy.get(`${output} [data-slot="canvas-relation-fields"] [data-field-id]`).should((rows) => {
          expect([...rows].map((row) => row.getAttribute('data-field-id'))).to.deep.equal(expected);
        });
      });
      cy.then(() => {
        expect(getE2eApiCalls(/\/data-sample/, 'GET')).to.have.length(0);
        expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
      });
      cy.get(`${properties} [data-slot="canvas-relational-collapse"]`).click();
      hoverWorkbenchCard(card);
      cy.get(card)
        .closest('[data-slot="canvas-relational-card"]')
        .find('[data-slot="canvas-node-execute"]')
        .focus()
        .should('be.visible')
        .click();
      cy.get(`${data} table`).should('contain.text', 'C-001');
      cy.get(`${data} header`)
        .should('have.length', 1)
        .find('h2')
        .should(
          'have.text',
          'Data from INNER JOIN · #' + (wrapped ? '2' : '1') + ' · Customer orders'
        );
      cy.get(`${data} [data-slot="data-grid-toolbar"] [data-slot="canvas-model-preview"]`).should(
        'be.visible'
      );
      cy.get(`${data} [data-slot="data-sample-summary"]`)
        .parent()
        .find('[data-slot="live-preview-facts"]')
        .should('be.visible');
      cy.get(data)
        .should('have.css', 'min-height', '0px')
        .and('have.css', 'min-width', '0px')
        .and('have.css', 'overflow', 'hidden');
      cy.get(data).should(
        'not.have.descendants',
        '[data-slot="canvas-relational-tree-inline-editor"]'
      );
      cy.then(() => {
        const calls = getE2eApiCalls(/\/data-sample/, 'GET');
        expect(calls).to.have.length(1);
        expect(calls[0]!.url.searchParams.get('relationId')).to.equal(relationId);
        expect(calls[0]!.url.searchParams.get('limit')).to.equal('20');
        expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
      });
      cy.get(card).click();
      cy.get(`${properties} [data-slot="canvas-operation-properties-tab"]`).click();
      cy.get(properties).should('not.have.descendants', 'input, select, textarea');
      cy.get(`${data} table`).should('contain.text', 'C-001');
      cy.then(() => expect(getE2eApiCalls(/\/data-sample/, 'GET')).to.have.length(1));
      cy.get(card).rightclick();
      cy.get('[data-slot="canvas-relational-execute-operation"]').click();
      cy.wrap(null).should(() => expect(getE2eApiCalls(/\/data-sample/, 'GET')).to.have.length(2));
      cy.then(() => expect(semanticWrites('join-transform')).not.to.have.length(0));
      if (wrapped) checkFinalOutputSelection();
      const requestCount = wrapped ? 5 : 2;
      cy.get(`${data} table`)
        .should('contain.text', 'C-001')
        .then(() => {
          const writesBefore = semanticWrites('join-transform').length;
          dragWorkbenchSource('customers');
          cy.get('[data-pending="true"][data-operator="read"]').should('have.length', 1);
          cy.get(card).closest('li').find('[data-slot="canvas-node-execute"]').should('be.enabled');
          cy.get(`${data} table`).should('not.exist');
          cy.get('[data-slot="canvas-operation-data-pending"]')
            .should('be.visible')
            .and('contain.text', 'Customer orders');
          cy.then(() => {
            expect(getE2eApiCalls(/\/data-sample/, 'GET')).to.have.length(requestCount);
            expect(semanticWrites('join-transform')).to.have.length(writesBefore);
          });
          cy.get('[data-slot="canvas-relational-output-input-port"]').focus().trigger('keydown', {
            eventConstructor: 'KeyboardEvent',
            key: 'Delete',
          });
          cy.get(card)
            .closest('li')
            .find('[data-slot="canvas-node-execute"]')
            .should('be.disabled');
          cy.get(`${data} table`).should('not.exist');
          cy.then(() => {
            expect(getE2eApiCalls(/\/data-sample/, 'GET')).to.have.length(requestCount);
            expect(semanticWrites('join-transform')).to.have.length(writesBefore);
          });
          cy.get('[data-slot="canvas-relational-tree-cancel"]').should('be.visible').click();
          assertModelDraftIsDurable();
          cy.get('[data-slot="canvas-model-tab-close"]').click();
          cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
          cy.get('[data-slot="canvas-model-main-tab"]').should('not.exist');
          cy.get('[data-slot="canvas-workspace-tab"]').should('have.attr', 'aria-selected', 'true');
          cy.then(() => {
            expect(semanticWrites('join-transform')).to.have.length(writesBefore);
            expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
          });
        });
    });
  }
});
