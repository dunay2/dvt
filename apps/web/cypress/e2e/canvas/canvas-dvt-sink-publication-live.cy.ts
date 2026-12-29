/** Public authoring -> immutable PlanRef -> one explicit PostgreSQL Sink -> rendered rows. */
import {
  WorkspaceGraphAuthoringDraftSchema,
  type DvtPostgresPublicationEvidence,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';

import {
  clickCanvasAddCatalogAction,
  clickCanvasContextMenuAction,
  openCanvasContextMenuAt,
} from '../../support/canvasExecutionSelection';
import {
  connectCanvasNodes,
  getVisibleCanvasNodeByCardTitle,
} from '../../support/canvasGraphAuthoring';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { hasLiveProtectedRuntimeEnv, readLiveGraphDraft } from '../../support/liveProtectedRuntime';
import {
  loadPublicationRows,
  runPublicationModel,
  waitForPublicationConfig,
} from '../../support/postgresPublicationFlow';
import {
  createPublicationWorkspace,
  publicationColumns,
  publicationRows,
} from '../../support/postgresPublicationInputs';
import { openWorkbenchProperties } from '../../support/relationalWorkbench/navigation';

describe('Explicit PostgreSQL Sink live', () => {
  beforeEach(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
    resetE2eApiStubs();
  });

  it('authors and reloads a transient TRIM/JOIN model, then publishes only through its explicit Sink', () => {
    let scope: WorkspaceGraphDraftScope;
    let sinkId = '';
    let modelId = '';
    let connectionId = '';
    const schema: unknown = Cypress.env('postgresTargetSchema');
    if (typeof schema !== 'string' || schema.trim().length === 0)
      throw new Error('postgresTargetSchema is required');
    const relation = 'pcv1_explicit_sink';
    createPublicationWorkspace('Explicit Sink').then((workspace) => {
      ({ scope, modelId, connectionId } = workspace);
      makeModelEphemeral(workspace, { schema, relation: `${relation}_intermediate` });
    });
    openCanvasContextMenuAt(1050, 700);
    clickCanvasContextMenuAction('open-add-node-catalog');
    clickCanvasAddCatalogAction('create-node', 'dvt:sink');
    getVisibleCanvasNodeByCardTitle('Sink 1')
      .invoke('attr', 'data-id')
      .then((id) => {
        sinkId = id!;
      });
    cy.get('[data-slot="canvas-draft-save-status"]').should('not.exist');
    connectCanvasNodes('Model 1', 'Sink 1');
    // In overview the two inputs are inside the model, with only the Sink edge visible.
    cy.get('[data-testid="canvas-viewport"]:visible').then(($viewport) => {
      if ($viewport.is('[data-overview]')) {
        cy.wrap($viewport).find('[data-slot="canvas-card-density"]').click();
      }
    });
    cy.get('[data-testid="canvas-viewport"]:visible').should('not.have.attr', 'data-overview');
    cy.get('.react-flow__edge').should('have.length', 3);
    cy.then(() => configureSink(scope, { sinkId, connectionId, schema, relation }));
    cy.get('[data-slot="canvas-draft-save-status"]').should('not.exist');
    cy.then(() => assertSavedSink(scope, { modelId, sinkId, connectionId, schema, relation }));
    cy.reload();
    cy.then(() => {
      assertReloadedSink({ sinkId, connectionId, relation });
    });
    cy.intercept('GET', '**/source-data-sample?*').as('publicationSample');
    cy.then(() =>
      runPublicationModel({
        modelId: sinkId,
        scope,
        loseReceipt: true,
        rowsWritten: publicationRows.length,
      })
    ).then(({ runId, evidence }) => {
      expect(evidence.target).to.deep.include({ schema, relation });
      expect(evidence.publication.nodeId).to.equal(sinkId);
      expect(evidence.publication.outcome).to.equal('created');
      loadPublicationRows(evidence.publication.token, publicationRows, publicationColumns);
      assertPublicationReturn(runId, sinkId, evidence);
    });
  });
});

function configureSink(
  scope: WorkspaceGraphDraftScope,
  { sinkId, connectionId, schema, relation }: Omit<SinkTarget, 'modelId'>
): void {
  openWorkbenchProperties(sinkId);
  cy.get('[data-slot="canvas-card-metrics-switch"]')
    .should('have.attr', 'aria-checked', 'false')
    .click()
    .should('have.attr', 'aria-checked', 'true');
  cy.contains('[role="tab"]', /^Sink$/).click();
  cy.get('select[name="dvt-sink-connection"]').should('have.value', '').select(connectionId);
  cy.get('input[name="dvt-sink-schema"]').clear().type(schema);
  cy.get('input[name="dvt-sink-table"]').clear().type(relation);
  cy.get('select[name="dvt-sink-materialization"]').should('have.value', 'table');
  cy.get('select[name="dvt-sink-write-mode"]').should('have.value', 'replace');
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', /^Apply$/).click();
  waitForPublicationConfig(scope, sinkId, {
    schema,
    table: relation,
    connectionRef: { connectionId },
  });
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
}

function assertPublicationReturn(
  runId: string,
  sinkId: string,
  evidence: DvtPostgresPublicationEvidence
): void {
  const target = `${evidence.target.schema}.${evidence.target.relation}`;
  cy.contains('[data-slot="run-detail-tabs"] [role="tab"]', /^Summary$/).click();
  cy.get('[data-slot="run-itinerary-card"]')
    .should('contain.text', 'pcv1.customers')
    .and('contain.text', 'pcv1.orders')
    .and('contain.text', target);
  cy.get(`a[href="/canvas?runId=${encodeURIComponent(runId)}"]`).click();
  cy.get(`.react-flow__node[data-id="${sinkId}"]`, { timeout: 30_000 })
    .contains('[data-slot="graph-node-operational-metric"]', 'Rows')
    .find('[data-slot="graph-node-metric-hotspot"]')
    .should('have.text', String(evidence.rowsWritten));
  cy.get('[data-slot="shell-run-status-indicator"]')
    .should('have.attr', 'aria-label')
    .and('contain', `Completed ${runId}`);
  cy.get(`a[href="/runs/${encodeURIComponent(runId)}?tab=result"]`)
    .should('contain.text', 'Completed')
    .click();
  cy.get('[data-slot="run-dvt-publication-target"]').should('have.text', target);
}

type SinkTarget = {
  modelId: string;
  sinkId: string;
  connectionId: string;
  schema: string;
  relation: string;
};

function assertSavedSink(
  scope: WorkspaceGraphDraftScope,
  { modelId, sinkId, connectionId, schema, relation }: SinkTarget
): void {
  readLiveGraphDraft(scope).then(({ status, body }) => {
    expect(status).to.equal(200);
    const draft = WorkspaceGraphAuthoringDraftSchema.parse(
      (body as { record: { draft: unknown } }).record.draft
    );
    const inputs = draft.edges.filter((edge) => edge.targetId === modelId);
    expect(draft.edges).to.have.length(3);
    expect(new Set(inputs.map((edge) => edge.sourceId)).size).to.equal(2);
    const publishesToSink = draft.edges.some(
      (edge) => edge.sourceId === modelId && edge.targetId === sinkId
    );
    expect(publishesToSink, 'Model output is connected to its Sink').to.equal(true);
    const transformConfig = draft.nodes.find((node) => node.id === modelId)!.metadata!.config;
    expect(transformConfig)
      .to.include({ materialized: 'ephemeral' })
      .and.not.have.property('resultTarget');
    expect(draft.nodes.find((node) => node.id === sinkId)!.metadata!.config).to.deep.include({
      schema,
      table: relation,
      materialization: 'table',
      writeMode: 'replace',
      connectionRef: { schemaVersion: 'connection-ref.v1', connectionId, provider: 'postgres' },
    });
  });
}

function makeModelEphemeral(
  {
    scope,
    modelId,
    connectionId,
  }: {
    scope: WorkspaceGraphDraftScope;
    modelId: string;
    connectionId: string;
  },
  { schema, relation }: { schema: string; relation: string }
): void {
  openWorkbenchProperties(modelId);
  cy.get('select[name="dvt-transform-materialization"]').select('table');
  cy.get('select[name="dvt-transform-result-connection"]').select(connectionId);
  cy.get('[data-slot="dvt-transform-result-target"] [role="alert"]')
    .should('contain.text', 'Schema is required.')
    .and('contain.text', 'Table is required.');
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', /^Apply$/).should('be.disabled');
  cy.get('input[name="dvt-transform-result-schema"]').clear().type(schema);
  cy.get('input[name="dvt-transform-result-relation"]').clear().type(relation);
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', /^Apply$/).click();
  waitForPublicationConfig(scope, modelId, {
    materialized: 'table',
    resultTarget: { relation },
  });
  cy.get('select[name="dvt-transform-materialization"]').should('be.visible').select('ephemeral');
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', /^Apply$/).click();
  waitForPublicationConfig(scope, modelId, { materialized: 'ephemeral' });
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
  cy.get('.react-flow__controls-fitview').click();
  openWorkbenchProperties(modelId);
  cy.get('[data-slot="dvt-transform-result-target"]').should('not.exist');
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
}

function assertReloadedSink({
  sinkId,
  connectionId,
  relation,
}: {
  sinkId: string;
  connectionId: string;
  relation: string;
}): void {
  cy.get(`.react-flow__node[data-id="${sinkId}"]`, { timeout: 20_000 }).should('exist');
  cy.get('.react-flow__controls-fitview').click();
  openWorkbenchProperties(sinkId);
  cy.contains('[role="tab"]', /^Sink$/).click();
  cy.get('select[name="dvt-sink-connection"]').should('have.value', connectionId);
  cy.get('input[name="dvt-sink-table"]').should('have.value', relation);
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
}
