/** Connect a published model through Flow, then prove a display edit keeps the native read. */
import {
  DvtTransformAuthoringAuthorityV1Schema,
  WorkspaceGraphDraftReadResponseSchema,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import {
  decodeDvtSubstraitSemanticDocument,
  type DvtSubstraitSemanticDraft,
} from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { buildCanvasAuthoringDraft } from '../../support/canvasDrafts/buildCanvasAuthoringDraft';
import { connectCanvasNodes } from '../../support/canvasGraphAuthoring';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { seedLiveSelectedClosureDraft } from '../../support/liveCanvasDraftAuthoring';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveGraphDraft,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import { livePostgresDatabaseName } from '../../support/liveWarehouseSourceImport';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import {
  openWorkbenchModel,
  openWorkbenchProperties,
  dragWorkbenchSource,
  connectWorkbenchProducer,
  setWorkbenchInputsOpen,
} from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';

const producer = 'dvt-transform-1';
const consumer = 'orphan-transform-1';
const renamed = 'Customer list';

function prepareModels(): void {
  const draft = buildCanvasAuthoringDraft({
    authoringGenerated: true,
    title: 'Connected models',
    terminalTransformPreview: true,
    includeLooseNode: true,
    sourceDatabaseName: livePostgresDatabaseName(),
  });
  seedLiveSelectedClosureDraft({
    draft: {
      ...draft,
      nodes: draft.nodes.map((node) =>
        node.id === producer ? { ...node, kind: 'dvt:transform' } : node
      ),
      nodePositions: {
        'source-1': { x: 0, y: 0 },
        [producer]: { x: 480, y: 0 },
        [consumer]: { x: 960, y: 0 },
      },
    },
  });
}

function openFlow(): void {
  visitWithLiveWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
    },
  });
  cy.get('.react-flow__pane', { timeout: 20000 }).should('be.visible');
  cy.get('.react-flow__controls-fitview').click();
}

function composeModels(): void {
  cy.intercept('PUT', '**/workspace/graph/draft').as('connect');
  connectCanvasNodes('Transform 1', 'Orphan Transform');
  cy.wait('@connect').its('response.statusCode').should('equal', 200);
  cy.get('.react-flow__edge[data-id="draft_edge_dvt-transform-1_orphan-transform-1"]').should(
    'be.visible'
  );
  openWorkbenchModel(consumer);
  dragWorkbenchSource('Transform 1');
  cy.get('[data-pending="true"][data-operator="read"]').closest('li').as('sourceStep');
  workbenchOperation('field_transform').click();
  cy.get('[data-pending-operation="true"]').should('have.length', 1).as('stagedUnaryTarget');
  connectWorkbenchProducer({ producer: '@sourceStep', consumer: '@stagedUnaryTarget' });
  connectWorkbenchProducer({
    producer: '@stagedUnaryTarget',
    consumer: '[data-slot="canvas-relational-output-input-port"]',
    port: null,
  });
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
  assertModelDraftIsDurable();
}

type Identities = Readonly<{
  producerRoot: string;
  upstream: DvtSubstraitSemanticDraft['sidecar'];
  downstream: DvtSubstraitSemanticDraft['sidecar'];
}>;

function publication(draft: WorkspaceGraphAuthoringDraft, id: string): DvtSubstraitSemanticDraft {
  const model = draft.nodes.find((node) => node.id === id);
  const authority = DvtTransformAuthoringAuthorityV1Schema.parse(
    model?.metadata?.transformAuthoring
  );
  return decodeDvtSubstraitSemanticDocument(authority.semanticDocument);
}

function savedRelations(title: string): Cypress.Chainable<Identities> {
  return readLiveGraphDraft().then(({ body }) => {
    const response = WorkspaceGraphDraftReadResponseSchema.parse(body);
    if (response.kind !== 'ok') throw new Error('Missing saved model chain');
    return connectedIdentities(response.record.draft, title);
  });
}

function connectedIdentities(draft: WorkspaceGraphAuthoringDraft, title: string): Identities {
  expect(draft.nodes.find((node) => node.id === producer)?.name).to.equal(title);
  expect(
    draft.edges.filter((edge) => edge.sourceId === producer && edge.targetId === consumer)
  ).to.have.length(1);
  const upstream = publication(draft, producer);
  const downstream = publication(draft, consumer);
  const { index } = deriveSubstraitSchemas(upstream);
  const root = index.relations.get(index.rootId)!;
  const read = downstream.sidecar.relations.find(
    (relation) => relation.producerRef?.nodeId === producer
  );
  expect(read?.relationId).to.be.a('string').and.not.be.empty;
  expect(root.fields.map((field) => field.displayName)).to.deep.equal(['customer']);
  expect(read?.producerRef?.fields.map((field) => field.producerFieldId)).to.deep.equal(
    root.fields.map((field) => field.fieldId)
  );
  return {
    producerRoot: root.binding.relationId,
    upstream: upstream.sidecar,
    downstream: downstream.sidecar,
  };
}

function renameModel(): void {
  cy.get('[data-slot="canvas-model-main-tab"][aria-selected="true"]').focus();
  cy.press(Cypress.Keyboard.Keys.DELETE);
  cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
  openWorkbenchProperties(producer);
  cy.get('[data-slot="canvas-node-workbench-tab-general"]').click();
  cy.intercept('PUT', '**/workspace/graph/draft').as('rename');
  cy.get('input[name="node-name"]').clear().type(renamed);
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', /^Apply$/)
    .should('be.enabled')
    .click();
  cy.wait('@rename').its('response.statusCode').should('equal', 200);
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
}

describe('Live model relation identity', () => {
  it('selects a fresh model, retains the read across rename and reopens its published fields', () => {
    if (!hasLiveProtectedRuntimeEnv()) throw new Error('A protected workspace is required');
    resetE2eApiStubs();
    cy.viewport(1760, 1100);
    prepareModels();
    openFlow();
    composeModels();
    savedRelations('Transform 1').then((before) => {
      renameModel();
      savedRelations(renamed).should('deep.equal', before);
      cy.reload();
      cy.get(`.react-flow__node[data-id="${producer}"]`, { timeout: 20000 }).should(
        'contain.text',
        'Customer List'
      );
      openWorkbenchModel(consumer);
      setWorkbenchInputsOpen(true);
      cy.contains('[data-slot="canvas-relational-tree-source"]', renamed).should('be.visible');
      assertModelDraftIsDurable();
      savedRelations(renamed).should('deep.equal', before);
    });
  });
});
