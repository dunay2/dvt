/** Configure a new equality JOIN over PostgreSQL integer aliases and reopen the saved model. */
import { deriveSubstraitSchemas, isSchemaTypeNullable } from '@dvt/substrait-analysis';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { normalizeProjectCanvasDraft } from '../../../src/app/views/canvas/canvasProjectCanvasLifecycle';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import {
  connectWorkbenchProducer,
  dragWorkbenchSource,
  openWorkbenchModel,
  revisitWorkbenchCanvas,
  visitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';
import { confirmPendingJoinFieldPair } from '../../support/relationalWorkbench/pendingComposition';
import {
  semanticDocumentFromWrite,
  semanticWrites,
} from '../../support/relationalWorkbench/persistence';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

const sources = [
  { name: 'customers', declaration: 'integer', nullable: false },
  { name: 'orders', declaration: 'int4', nullable: true },
];

const read = '[data-slot="canvas-relational-tree-node"][data-operator="read"]';

function openModelWithIntegerKeys(keys: readonly string[]): void {
  const draft = stubWorkbenchScenario('pending-join');
  for (const { name, declaration, nullable } of sources) {
    const node = draft.nodes.find((entry) => entry.id === 'source-' + name)!;
    node.metadata = {
      ...node.metadata,
      columns: keys.map((name) => ({ name, type: declaration, nullable })),
    };
  }
  Object.assign(draft, normalizeProjectCanvasDraft(draft));
  visitWorkbenchCanvas();
  openWorkbenchModel();
}

function configureJoin(keys: readonly string[]): void {
  cy.viewport(1440, 900);
  openModelWithIntegerKeys(keys);
  for (const [port, { name }] of sources.entries()) {
    dragWorkbenchSource(name, { x: 120, y: 120 + port * 160 });
    cy.contains(read, name).closest('li').as(name);
  }
  workbenchOperation('inner_join').click();
  cy.get('[data-pending-operation="true"]').last().as('join', { type: 'static' });
  connectWorkbenchProducer({ producer: '@customers', consumer: '@join', port: 0 });
  connectWorkbenchProducer({ producer: '@orders', consumer: '@join', port: 1 });
}

function assertSavedReads(keys: readonly string[]): void {
  const writes = semanticWrites('join-transform');
  expect(writes).to.have.length(1);
  const document = decodeDvtSubstraitSemanticDocument(semanticDocumentFromWrite(writes[0]!));
  const { index, schemas } = deriveSubstraitSchemas(document);
  const reads = [...index.relations.values()].filter(({ binding }) => binding.sourceRef != null);
  expect(reads).to.have.length(sources.length);
  for (const { name, nullable } of sources) {
    const sourceObjectId = 'relation/dvt/public/' + name;
    const read = reads.find(({ binding }) => binding.sourceRef?.sourceObjectId === sourceObjectId)!;
    expect(read.fields.map(({ displayName }) => displayName)).to.deep.equal(keys);
    const types = schemas
      .get(read.binding.relationId)!
      .map(({ type }) => [type.kind.case, isSchemaTypeNullable(type)]);
    expect(types).to.deep.equal(keys.map(() => ['i32', nullable]));
  }
}

function saveAndReopenJoin(keys: readonly string[]): void {
  connectWorkbenchProducer({
    producer: '@join',
    consumer: '[data-slot="canvas-relational-output-input-port"]',
    port: null,
  });
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
  assertModelDraftIsDurable();
  cy.then(() => assertSavedReads(keys));
  revisitWorkbenchCanvas();
  openWorkbenchModel();
  cy.get(read).should('have.length', 2);
  for (const { name } of sources) cy.contains(read, name).should('exist');
  cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').click();
}

function expectSavedPair(key: string): void {
  cy.get('[data-slot="semantic-workbench-join-condition-row"]:visible')
    .should('have.length', 1)
    .and('contain.text', 'customers.' + key)
    .and('contain.text', '=')
    .and('contain.text', 'orders.' + key);
}

it('matches customer_id on integer and int4, then retains the typed equality after reload', () => {
  configureJoin(['customer_id']);
  saveAndReopenJoin(['customer_id']);
  expectSavedPair('customer_id');
});

it('keeps equally named integer candidates pending until an author selects the pair to save', () => {
  configureJoin(['customer_id', 'region_id']);
  confirmPendingJoinFieldPair('@join', 'region_id');
  saveAndReopenJoin(['customer_id', 'region_id']);
  expectSavedPair('region_id');
});
