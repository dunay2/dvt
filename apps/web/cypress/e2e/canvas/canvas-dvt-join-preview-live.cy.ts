/**
 * Owned concern: prove protected JOIN publication and publication-bound Run rows.
 * @baseline ADR-0066 and GH-3021: immutable Run evidence does not promise historical rows.
 * @decision Author A and B through public UI in a newly created, authorized workspace.
 * @consequence Real source rows, rendered samples and old-token rejection share one oracle.
 * @version 1.0.0
 */
import {
  CanvasPostgresPlanEvidenceSchema,
  CanvasPostgresPlanHistorySchema,
  canvasPostgresPlanSubject,
  DVT_POSTGRES_JOIN_PROFILE_ID,
  TransformSqlProjectionResponseSchema,
  DvtOperationalRunWorkloadV1Schema,
  DvtSubstraitSemanticDocumentV1Schema,
  SourceDataSampleResponseSchema,
  DvtPostgresPublicationEvidenceSchema,
  KNOWN_STEP_KINDS,
  WorkspaceGraphAuthoringDraftSchema,
  type TransformSqlProjectionResponse,
  type DvtPostgresPublicationEvidence,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';

import documents from '../../../../../packages/@dvt/postgres-projection/test/fixtures/inner-join-documents.json';
import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import { runPublicationSampleCopy } from '../../../src/app/views/runs/runPublicationSampleCopy';
import {
  clickPreviewExecutionPlan,
  getVisibleCanvasNode,
  selectCanvasClosure,
} from '../../support/canvasExecutionSelection';
import { getVisibleCanvasNodeByCardTitle } from '../../support/canvasGraphAuthoring';
import { revealCanvasSourceCard } from '../../support/canvasNodeInteraction';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { seedLiveSelectedClosureDraft } from '../../support/liveCanvasDraftAuthoring';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveGraphDraft,
  resolveLiveWorkspaceSession,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import { livePostgresDatabaseName } from '../../support/liveWarehouseSourceImport';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import {
  createPublicationWorkspace,
  runPublicationModel,
  loadPublicationRows,
  publicationRows,
  transformInspector,
  writePublicationFormula,
} from '../../support/postgresPublicationFlow';
import {
  editWorkbenchInspector,
  openWorkbenchModel,
  openWorkbenchProperties,
} from '../../support/relationalWorkbench/navigation';
import { startRunAndVerifyPublication } from '../../support/semanticLive/execution';
import { importSemanticModel, modelId as joinModelId } from '../../support/semanticLive/fixture';

type Publication = { runId: string; evidence: DvtPostgresPublicationEvidence };
type Workspace = { scope: WorkspaceGraphDraftScope; modelId: string; connectionId: string };
const sampleTarget = 'pcv1_result';
const joinTarget = 'joined_orders';
const joinSources = ['source-orders', 'source-client', 'source-order_details'] as const;

function liveTargetSchema(): string {
  const schema: unknown = Cypress.env('postgresTargetSchema');
  if (typeof schema !== 'string' || !schema.trim())
    throw new Error('Cypress env postgresTargetSchema is required for publication proof.');
  return schema.trim();
}

function configurePublication(
  { scope, modelId, connectionId }: Workspace,
  targetSchema: string
): void {
  openWorkbenchProperties(modelId);
  cy.get('select[name="dvt-transform-materialization"]').select('table');
  cy.get('select[name="dvt-transform-result-connection"]').select(connectionId);
  cy.get('input[name="dvt-transform-result-schema"]').clear().type(targetSchema);
  cy.get('input[name="dvt-transform-result-relation"]').clear().type(sampleTarget);
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', /^Apply$/).click();
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
  openWorkbenchModel(modelId);
  assertModelDraftIsDurable();
  readLiveGraphDraft(scope).then(({ status, body }) => {
    expect(status).to.equal(200);
    const draft = WorkspaceGraphAuthoringDraftSchema.parse(
      (body as { record: { draft: unknown } }).record.draft
    );
    expect(draft.nodes.find((node) => node.id === modelId)?.metadata?.config).to.deep.include({
      materialized: 'table',
      resultTarget: {
        schemaVersion: 'dvt-transform-result-target.v1',
        connectionRef: { schemaVersion: 'connection-ref.v1', connectionId, provider: 'postgres' },
        schema: targetSchema,
        relation: sampleTarget,
      },
    });
  });
}

function reopenModel(modelId: string): void {
  getVisibleCanvasNodeByCardTitle('Model 1').should('have.attr', 'data-id', modelId);
  openWorkbenchModel(modelId);
}

function verifyPersistedExpression(modelId: string): void {
  cy.reload();
  reopenModel(modelId);
  assertModelDraftIsDurable();
  cy.get('[data-operator="project"]').should('have.length', 1).click();
  cy.get(transformInspector)
    .find('[data-slot="relation-output-field"]')
    .should('contain.text', 'customer_clean');
  cy.get(transformInspector).find('[data-slot="canvas-operation-tree-tab"]').click();
  cy.get(transformInspector)
    .find('[data-slot="canvas-relational-expression-tree"]')
    .should('contain.text', 'TRIM');
  cy.get(transformInspector)
    .find('[data-slot="canvas-relational-edit"]')
    .should('have.attr', 'aria-pressed', 'false');
  cy.get('[data-slot="canvas-model-tab-close"]').click();
}

function observePublicationSamples(scope: WorkspaceGraphDraftScope): () => number {
  let samples = 0;
  cy.intercept('GET', '**/source-data-sample?*', (request) => {
    samples += 1;
    const query = new URL(request.url).searchParams;
    expect(query.get('projectId')).to.equal(scope.projectId);
    expect(query.get('environmentId')).to.equal(scope.environmentId);
    request.continue();
  }).as('publicationSample');
  return () => samples;
}

function changePublicationExpression(modelId: string): void {
  cy.visit('/canvas');
  reopenModel(modelId);
  cy.get('[data-operator="project"]').should('have.length', 1).click();
  editWorkbenchInspector(transformInspector);
  cy.contains(`${transformInspector} [data-slot="canvas-derived-output"]`, 'customer_clean')
    .find('button')
    .click();
  writePublicationFormula('UPPER(TRIM("customer_name"))');
  assertModelDraftIsDurable();
  cy.get('[data-slot="canvas-model-tab-close"]').click();
}

function verifySuccessor(first: Publication, second: Publication): void {
  expect(second.runId).not.to.equal(first.runId);
  expect(second.evidence.plan.sha256).not.to.equal(first.evidence.plan.sha256);
  expect(second.evidence.publication.token).not.to.equal(first.evidence.publication.token);
  expect(second.evidence.publication.predecessorToken).to.equal(first.evidence.publication.token);
  expect(second.evidence.target).to.deep.equal(first.evidence.target);
  loadPublicationRows(second.evidence.publication.token, [
    ['10', ' Ana ', 'ANA', '1', '10', '100'],
    ['20', ' Luis ', 'LUIS', '2', '20', '200'],
    ['30', null, null, '3', '30', '300'],
  ]);
}

function verifyReopenedPublication(first: Publication, sampleCount: () => number): void {
  cy.intercept('GET', `**/runs/${first.runId}?*`).as('reopenedPublicationA');
  cy.visit(`/runs/${first.runId}`);
  cy.wait('@reopenedPublicationA').then(({ response }) => {
    expect(DvtPostgresPublicationEvidenceSchema.parse(response?.body.publication)).to.deep.equal(
      first.evidence
    );
  });
  cy.reload();
  cy.wait('@reopenedPublicationA').its('response.statusCode').should('equal', 200);
  cy.get('[data-slot="run-result-tab"]').click();
  cy.get('[data-slot="run-dvt-publication-plan-sha"]').should(
    'have.text',
    first.evidence.plan.sha256
  );
  cy.get('[data-slot="run-dvt-publication-token"]').should(
    'have.text',
    first.evidence.publication.token
  );
  cy.then(() => expect(sampleCount(), 'Reopen/reload do not acquire rows').to.equal(2));
  cy.get('[data-slot="run-publication-sample-load"]').click();
  cy.wait('@publicationSample').then(({ request, response }) => {
    expect(new URL(request.url).searchParams.get('expectedPublicationToken')).to.equal(
      first.evidence.publication.token
    );
    expect(response?.statusCode).to.equal(409);
    expect(response?.body).to.deep.equal({
      error: { type: 'conflict', reason: 'warehouse_source_publication_changed' },
    });
  });
  cy.get('[data-slot="run-publication-sample"] [role="alert"]')
    .should('be.visible')
    .and('have.text', runPublicationSampleCopy.en.failures.publication_changed);
  cy.get('[data-slot="run-publication-sample"] table').should('not.exist');
  cy.then(() => expect(sampleCount()).to.equal(3));
  cy.get('[data-slot="run-dvt-publication-token"]').should(
    'have.text',
    first.evidence.publication.token
  );
  cy.screenshot('pcv1-run-a-preserved-after-publication-b');
}

function importJoinModel(): void {
  const semanticDocument = DvtSubstraitSemanticDocumentV1Schema.parse(documents.three);
  seedLiveSelectedClosureDraft({ emptyCanvas: true });
  visitWithLiveWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'es' }, version: 0 })
      );
    },
  });
  cy.get('html').should('have.attr', 'lang', 'es');
  cy.get('#app-loading-screen', { timeout: 30_000 }).should('not.exist');
  importSemanticModel(semanticDocument, {
    name: 'Orders + Client + Details',
    resultRelation: joinTarget,
  });
  revealCanvasSourceCard(joinSources[0]);
  for (const id of joinSources) {
    getVisibleCanvasNode(id).should('exist');
  }
}

function assertComparedPlans(original: TransformSqlProjectionResponse, body: unknown): void {
  const receipt = CanvasPostgresPlanEvidenceSchema.parse(body);
  expect(receipt.subject).to.deep.equal(canvasPostgresPlanSubject(original));
  expect(receipt.observation.original.operators.length).to.be.greaterThan(2);
  expect(receipt.observation.readable?.operators.length).to.be.greaterThan(2);
}

function previewJoin(): Cypress.Chainable<string> {
  cy.intercept('POST', '**/plans/preview', (request) => {
    expect(request.body).not.to.have.property('graphSource');
    expect(request.body.selection).to.deep.equal({ mode: 'upstream', nodeIds: [joinModelId] });
    request.continue();
  }).as('joinPreview');
  selectCanvasClosure([joinModelId]);
  clickPreviewExecutionPlan();
  return cy.wait('@joinPreview', { timeout: 30_000 }).then(({ response }) => {
    expect(response?.statusCode).to.equal(200);
    const preview = response!.body;
    expect(preview.plan.steps).to.have.length(1);
    const [step] = preview.plan.steps;
    expect(step.kind).to.equal(KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD);
    const workload = DvtOperationalRunWorkloadV1Schema.parse(step.stepTypeConfig);
    expect(workload.schemaVersion).to.equal('dvt-operational-workload.v1');
    expect(workload.targetProjection.profileId).to.equal(DVT_POSTGRES_JOIN_PROFILE_ID);
    expect(workload.graph.selectedNodeIds).to.deep.equal([...joinSources, joinModelId].sort());
    expect(workload.graph.selectedEdgeIds).to.deep.equal(
      joinSources.map((id) => id + '-model').sort()
    );
    expect(workload.output).to.deep.include({ kind: 'transform-result', disposition: 'table' });
    expect(preview.planRef.planId).to.equal(preview.plan.metadata.planId);
    expect(preview.planRef.sha256).to.match(/^[a-f0-9]{64}$/);
    return String(preview.planRef.sha256);
  });
}

function verifyJoinRows(targetSchema: string): void {
  cy.get('[data-slot="run-detail-status"]', { timeout: 30_000 })
    .should('be.visible')
    .and('have.text', 'Completada');
  cy.get('[data-slot="run-itinerary-card"]').should('be.visible');
  cy.get('[data-slot="run-result-tab"]').click();
  cy.get('[data-slot="run-dvt-postgres-publication-card"]')
    .should('be.visible')
    .and('contain.text', `${targetSchema}.${joinTarget}`);

  const sampleQuery = new URLSearchParams({
    ...resolveLiveWorkspaceSession(),
    objectId: `relation/${livePostgresDatabaseName()}/${targetSchema}/${joinTarget}`,
    limit: '10',
  });
  cy.request({
    method: 'GET',
    url: `${String(Cypress.env('apiBaseUrl'))}/workspace/warehouse/connections/local-postgres-proof/source-data-sample?${sampleQuery.toString()}`,
    headers: { Authorization: `Bearer ${String(Cypress.env('apiBearerToken'))}` },
    auth: { bearer: String(Cypress.env('apiBearerToken')) },
  }).then((response) => {
    expect(response.status).to.equal(200);
    const sample = SourceDataSampleResponseSchema.parse(response.body);
    expect(sample.columns.map(({ name }) => name)).to.deep.equal([
      'order_id',
      'client_id',
      'client_client_id',
      'country',
      'product',
    ]);
    expect(sample.rows.map(({ values }) => [...values]).sort()).to.deep.equal(
      [
        ['1', 'C-001', 'C-001', 'ES', 'Book'],
        ['2', 'C-014', 'C-014', 'US', 'Pen'],
        ['3', 'C-001', 'C-001', 'ES', 'Laptop'],
      ].sort()
    );
  });
}

describe('N-input DVT Run live', () => {
  beforeEach(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
    resetE2eApiStubs();
  });

  it('authors two inputs, publishes A then B, and never presents B rows as reopened A', () => {
    const schema = liveTargetSchema();
    createPublicationWorkspace('PCV1 publication').then((workspace) => {
      configurePublication(workspace, schema);
      verifyPersistedExpression(workspace.modelId);
      const sampleCount = observePublicationSamples(workspace.scope);
      runPublicationModel(workspace.modelId, workspace.scope).then((first) => {
        expect(first.evidence.target).to.deep.include({ schema, relation: sampleTarget });
        expect(sampleCount(), 'Opening a Run does not acquire rows').to.equal(0);
        loadPublicationRows(first.evidence.publication.token, publicationRows);
        changePublicationExpression(workspace.modelId);
        runPublicationModel(workspace.modelId, workspace.scope).then((second) =>
          verifySuccessor(first, second)
        );
        verifyReopenedPublication(first, sampleCount);
      });
    });
  });

  it('compares both PostgreSQL estimates for an imported JOIN without starting a Run', () => {
    cy.viewport(1280, 720);
    importJoinModel();
    cy.intercept('POST', '**/runs/start').as('unexpectedStart');
    cy.intercept('GET', '**/transforms/*/sql?*').as('sqlProjection');
    cy.intercept('GET', '**/transforms/*/sql/plans?*').as('history');
    cy.intercept('POST', '**/transforms/*/sql/plans?*').as('observe');
    let firstRequest: string;
    openWorkbenchProperties(joinModelId);
    cy.get('[data-slot="canvas-node-workbench-tab-code"]').click();
    cy.wait('@sqlProjection').then(({ request, response }) => {
      expect(request.query.presentation).to.equal('readable');
      const original = TransformSqlProjectionResponseSchema.parse(response?.body);
      expect(original.presentation?.status).to.equal('rewritten');
      expect(original.presentation).not.to.have.property('comparison');
      cy.get('[data-slot="canvas-sql-compare"]')
        .should('be.visible')
        .and('contain.text', 'Comparar planes')
        .click();
      cy.wait('@history').then(({ response: previous }) =>
        expect(previous?.body).to.deep.equal([])
      );
      cy.wait('@observe').then(({ request: next, response: observed }) => {
        expect(next.body).not.to.have.property('sql');
        assertComparedPlans(original, observed?.body);
        firstRequest = CanvasPostgresPlanEvidenceSchema.parse(observed?.body).requestId;
        expect(firstRequest).to.equal(next.body.requestId);
      });
    });
    cy.get('[data-slot="canvas-sql-plans"]')
      .should('be.visible')
      .and('contain.text', 'Coste total')
      .and('contain.text', 'Filas estimadas')
      .find('table')
      .should('have.length', 2);
    cy.screenshot('postgres-join-plan-comparison');
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get('[data-slot="canvas-sql-plans"]').should('not.exist');
    cy.get('[data-slot="canvas-sql-compare"]').should('be.focused');
    cy.reload();
    cy.get('#app-loading-screen', { timeout: 30000 }).should('not.exist');
    openWorkbenchProperties(joinModelId);
    cy.get('[data-slot="canvas-node-workbench-tab-code"]').click();
    cy.get('[data-slot="canvas-sql-compare"]').should('be.visible').click();
    cy.wait('@history').then(({ response }) => {
      const history = CanvasPostgresPlanHistorySchema.parse(response?.body);
      expect(history.map((item) => item.requestId)).to.deep.equal([firstRequest]);
    });
    cy.get('[data-slot="canvas-plan-history"]')
      .should('be.visible')
      .then((select) => expect(select.val()).to.equal(firstRequest));
    cy.get('@observe.all').should('have.length', 1);
    cy.get('[data-slot="canvas-plan-refresh"]').click();
    cy.wait('@observe').then(({ response }) => {
      expect(CanvasPostgresPlanEvidenceSchema.parse(response?.body).requestId).not.to.equal(
        firstRequest
      );
    });
    cy.get('[data-slot="canvas-plan-history"] option').should('have.length', 2);
    cy.then(() => {
      cy.get('[data-slot="canvas-plan-history"]').select(firstRequest);
    });
    cy.get('@observe.all').should('have.length', 2);
    cy.get('@unexpectedStart.all').should('have.length', 0);
  });

  it('executes three semantic inputs as one workload and publishes the expected JOIN', () => {
    const schema = liveTargetSchema();
    importJoinModel();
    previewJoin().then((sha) => {
      cy.get('[data-testid="plan-preview-modal"]')
        .should('be.visible')
        .and('contain.text', 'source-order_details');
      startRunAndVerifyPublication(sha, 3);
    });
    verifyJoinRows(schema);
  });
});
