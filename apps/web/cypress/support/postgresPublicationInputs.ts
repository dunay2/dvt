/** Prepare a real PCV1 source pair and a writable consumer in a fresh project. */
import {
  WarehouseConnectionSchema,
  WorkspaceGraphAuthoringDraftSchema,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';

import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../src/app/stores/applicationLanguageStore';

import {
  clickCanvasAddCatalogAction,
  clickCanvasContextMenuAction,
  openCanvasContextMenuAt,
} from './canvasExecutionSelection';
import { connectCanvasNodes, getVisibleCanvasNodeByCardTitle } from './canvasGraphAuthoring';
import { createLiveProjectThroughUi } from './liveProjectAuthoring';
import { readLiveGraphDraft, visitWithLiveWorkspaceSession } from './liveProtectedRuntime';
import { livePostgresDatabaseName, placeRegisteredSource } from './liveWarehouseSourceImport';
import { assertModelDraftIsDurable } from './modelPersistence';
import { replaceNativeEditorText } from './nativeKeyboard';
import type { PublicationWorkspace } from './postgresPublicationFlow';
import { joinWorkbenchProducers } from './relationalWorkbench/joinChain';
import {
  connectWorkbenchProducer,
  dragWorkbenchSource,
  openWorkbenchModel,
} from './relationalWorkbench/navigation';
import { workbenchOperation } from './relationalWorkbench/operationMenu';

type SourcePair = readonly [string, string];

export const publicationColumns = [
  'customer_id',
  'customer_name',
  'customer_clean',
  'order_id',
  'customer_id_2',
  'amount',
];
export const publicationRows = [
  ['10', ' Ana ', 'Ana', '1', '10', '100'],
  ['20', ' Luis ', 'Luis', '2', '20', '200'],
  ['30', null, null, '3', '30', '300'],
];
export const transformInspector = '[data-slot="canvas-transform-inspector"]';
const derivedForm = '[data-slot="canvas-derived-output-form"]';

export function writePublicationFormula(formula: string): void {
  replaceNativeEditorText(`${derivedForm} [data-slot="formula-editor"] .monaco-editor`, formula);
  cy.get(derivedForm).find('.view-lines').should('have.text', formula);
  cy.get(derivedForm).find('button[type="submit"]').should('be.enabled').click();
  cy.get(derivedForm).should('not.exist');
}

export function createEmptyPostgresFlow(
  label: string
): Cypress.Chainable<WorkspaceGraphDraftScope> {
  let scope: WorkspaceGraphDraftScope;
  const projectName = `${label} ${Date.now()}`;
  cy.viewport(1440, 1000);
  visitWithLiveWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
    },
  });
  cy.get('#app-loading-screen', { timeout: 30_000 }).should('not.exist');
  cy.get('html').should('have.attr', 'lang', 'en');
  createLiveProjectThroughUi(projectName).then((createdScope) => {
    scope = createdScope;
    return readLiveGraphDraft(scope, { failOnStatusCode: false })
      .its('status')
      .should('equal', 404);
  });
  cy.get('[data-slot="canvas-playground-template-choice"]').should('be.enabled').click();
  cy.get('[data-testid="canvas-viewport"]').should('be.visible');
  return cy.then(() => scope);
}

/** Leave the import dialog on the verified connection so its caller can browse or finish. */
export function openLivePostgresImport(): Cypress.Chainable<string> {
  openCanvasContextMenuAt(350, 250);
  clickCanvasContextMenuAction('open-add-node-catalog');
  clickCanvasAddCatalogAction('open-source-import', 'dvt:source');
  cy.contains('[role="dialog"] button', 'New connection').click();
  cy.get('[data-slot="source-import-create-connection-name"]').type('PCV1 publication');
  cy.get('[data-slot="source-import-create-connection-type"]').select('postgres');
  cy.get('[data-slot="source-import-create-connection-database"]').type(livePostgresDatabaseName());
  cy.get('[data-slot="source-import-create-connection-credential-ref"]').type(
    'postgres:local-postgres-proof'
  );
  cy.intercept('POST', '**/workspace/warehouse/connections?*').as('publicationConnection');
  cy.contains('[role="dialog"] button', 'Create connection').click();
  cy.wait('@publicationConnection').its('response.statusCode').should('equal', 201);
  cy.contains('[role="dialog"] button', 'Test connection').click();
  cy.contains('[role="dialog"]', 'Connection passed', { timeout: 30_000 }).should('be.visible');
  return cy
    .get<{ response?: { body?: unknown } }>('@publicationConnection')
    .then(({ response }) => WarehouseConnectionSchema.parse(response?.body).id);
}

function createPublicationSources(tables: SourcePair): Cypress.Chainable<string> {
  let connectionId: string;
  openLivePostgresImport().then((id) => {
    connectionId = id;
  });
  cy.contains('[role="tab"]', 'Browse').click();
  for (const table of tables) {
    const objectId = `relation/${livePostgresDatabaseName()}/pcv1/${table}`;
    cy.get('[data-slot="source-import-object-search"]').clear().type(table);
    cy.get(`[data-source-import-object="${objectId}"]`, { timeout: 20_000 })
      .scrollIntoView()
      .dblclick();
    cy.get(`[data-source-import-object-select="${objectId}"]`).should(
      'have.attr',
      'data-state',
      'checked'
    );
  }
  cy.contains('[role="dialog"]', 'Selected: 2').should('be.visible');
  cy.contains('button', 'Add sources').should('be.enabled').click();
  cy.contains('[role="dialog"]', 'Sources imported', { timeout: 60_000 }).should('be.visible');
  cy.contains('[role="dialog"] button', 'Done').click();
  return cy.then(() => connectionId);
}

function composePublicationModel(modelId: string): void {
  openWorkbenchModel(modelId);
  dragWorkbenchSource('customers');
  cy.contains('[data-operator="read"]', 'customers').closest('li').as('customerProducer');
  workbenchOperation('field_transform').click();
  cy.get('[data-pending-operation="true"]').last().as('customerTransform', { type: 'static' });
  connectWorkbenchProducer({ producer: '@customerProducer', consumer: '@customerTransform' });
  cy.get(transformInspector).find('[data-slot="canvas-derived-output-trigger"]').click();
  cy.get(derivedForm).find('input[name="alias"]').type('customer_clean');
  writePublicationFormula('TRIM("customer_name")');
  dragWorkbenchSource('orders');
  cy.contains('[data-operator="read"]', 'orders').closest('li').as('orderProducer');
  joinWorkbenchProducers('@customerTransform', '@orderProducer', 'publicationJoin');
  connectWorkbenchProducer({
    producer: '@publicationJoin',
    consumer: '[data-slot="canvas-relational-output-input-port"]',
    port: null,
  });
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
  assertModelDraftIsDurable();
  cy.get('[data-slot="canvas-model-tab-close"]').click();
}

export function createPublicationWorkspace(label: string): Cypress.Chainable<PublicationWorkspace> {
  const workspace = createPublicationInputs(label, ['customers', 'orders']);
  return workspace.then((model) => {
    composePublicationModel(model.modelId);
    return cy.wrap(model, { log: false });
  });
}

/** Verify the result of the user's placements before any model navigation or zoom. */
function verifyPlacedCards(count: number): void {
  cy.get('[data-testid="canvas-viewport"] .react-flow__node:visible')
    .should('have.length', count)
    .should(($nodes) => {
      const pane = $nodes[0]!.closest('.react-flow')!.getBoundingClientRect();
      const bounds = Array.from($nodes, (element) => element.getBoundingClientRect());
      for (const [index, box] of bounds.entries()) {
        expect(box.left, 'card left').to.be.at.least(pane.left);
        expect(box.right, 'card right').to.be.at.most(pane.right);
        expect(box.top, 'card top').to.be.at.least(pane.top);
        expect(box.bottom, 'card bottom').to.be.at.most(pane.bottom);
        for (const other of bounds.slice(0, index)) {
          expect(
            box.right <= other.left ||
              box.left >= other.right ||
              box.bottom <= other.top ||
              box.top >= other.bottom,
            'cards stay separate'
          ).to.equal(true);
        }
      }
    });
}

export function createPublicationInputs(
  label: string,
  tables: SourcePair
): Cypress.Chainable<PublicationWorkspace> {
  let scope: WorkspaceGraphDraftScope;
  let connectionId = '';
  let modelId = '';
  createEmptyPostgresFlow(label).then((created) => {
    scope = created;
  });
  createPublicationSources(tables).then((id) => {
    connectionId = id;
  });
  cy.then(() => readLiveGraphDraft(scope)).then(({ status, body }) => {
    expect(status).to.equal(200);
    expect((body as { record: { scope: unknown } }).record.scope).to.deep.include(scope);
    const draft = WorkspaceGraphAuthoringDraftSchema.parse(
      (body as { record: { draft: unknown } }).record.draft
    );
    expect(draft.nodes.map((node) => node.name)).to.have.members(tables);
    draft.nodes.forEach((node, index) => {
      placeRegisteredSource(node.id, scope, { position: { x: 220, y: 140 + index * 240 } });
    });
  });
  verifyPlacedCards(2);
  openCanvasContextMenuAt(1050, 400);
  clickCanvasContextMenuAction('open-add-node-catalog');
  clickCanvasAddCatalogAction('create-node', 'dvt:transform');
  getVisibleCanvasNodeByCardTitle('Model 1')
    .invoke('attr', 'data-id')
    .then((id) => {
      modelId = id!;
    });
  cy.get('[data-slot="canvas-draft-save-status"]').should('not.exist');
  verifyPlacedCards(3);
  connectCanvasNodes(tables[0], 'Model 1');
  cy.get('.react-flow__edge').should('have.length', 1);
  cy.get('[data-slot="canvas-draft-save-status"]').should('not.exist');
  connectCanvasNodes(tables[1], 'Model 1');
  cy.get('.react-flow__edge').should('have.length', 2);
  cy.get('[data-slot="canvas-draft-save-status"]').should('not.exist');
  return cy.then(() => ({ scope, modelId, connectionId }));
}
