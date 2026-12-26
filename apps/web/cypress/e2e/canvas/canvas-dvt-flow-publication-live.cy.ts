/** Verify the selected revision, plan, Run, events and rows from three live PostgreSQL sources. */
import {
  ConnectedSourceRefSchema,
  DvtOperationalRunWorkloadV1Schema,
  DvtPostgresPublicationsSchema,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import type { Interception } from 'cypress/types/net-stubbing';

import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import { buildCanvasAuthoringDraft } from '../../support/canvasDrafts/buildCanvasAuthoringDraft';
import { buildScenarioDraft } from '../../support/canvasDrafts/scenario';
import {
  clickPreviewExecutionPlan,
  getVisibleCanvasNode,
} from '../../support/canvasExecutionSelection';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { seedLiveSelectedClosureDraft } from '../../support/liveCanvasDraftAuthoring';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveGraphDraft,
  readLiveRunEvents,
  readLiveRunSnapshot,
  resolveLiveWorkspaceSession,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import { livePostgresDatabaseName } from '../../support/liveWarehouseSourceImport';
import { liveTargetSchema, readPublicationRows } from '../../support/postgresPublicationFlow';
import { submitPublicationRun } from '../../support/startRunReceiptReplay';

const definition = {
  id: 'dvt-transform-1',
  name: 'Customer names',
  relation: 'customer_names',
  table: 'orders',
  column: 'customer',
  values: ['Ada', 'Grace', 'Linus'],
};
const instances = [
  {
    id: 'countries',
    name: 'Client countries',
    relation: 'client_countries',
    table: 'client',
    column: 'country',
    values: ['ES', 'US'],
  },
  {
    id: 'products',
    name: 'Ordered products',
    relation: 'ordered_products',
    table: 'order_details',
    column: 'product',
    values: ['Book', 'Pen', 'Laptop'],
  },
];
const outputs = [definition, ...instances];
const roots = outputs.map(({ id }) => id).sort();

function savedFlow(): WorkspaceGraphAuthoringDraft {
  const database = livePostgresDatabaseName();
  const schema = liveTargetSchema();
  const draft = buildCanvasAuthoringDraft({
    authoringGenerated: true,
    terminalTransformPreview: true,
    sourceDatabaseName: database,
    terminalTransformResultTarget: { schema, relation: definition.relation },
  });
  const source = draft.nodes.find((node) => node.role === 'input')!;
  const model = draft.nodes.find((node) => node.id === definition.id)!;
  const ref = ConnectedSourceRefSchema.parse(source.metadata?.['connectedSourceRef']);
  const nodes: WorkspaceGraphAuthoringDraft['nodes'][number][] = [
    { ...source, name: definition.table },
    { ...model, name: definition.name },
  ];
  const nodePositions = { ...draft.nodePositions };
  for (const [index, { id, name, relation, table, column }] of instances.entries()) {
    const nodeId = 'src-' + id;
    const y = 380 + 240 * index;
    nodePositions[nodeId] = { x: 40, y };
    nodePositions[id] = { x: 340, y };
    nodes.push(
      {
        ...source,
        id: nodeId,
        name: table,
        metadata: {
          schema: 'raw',
          tableName: table,
          columns: [{ name: column, type: 'text', nullable: false }],
          connectedSourceRef: { ...ref, sourceObjectId: `relation/${database}/raw/${table}` },
        },
      },
      {
        id,
        name,
        pluginId: model.pluginId,
        kind: model.kind,
        role: model.role,
        status: model.status,
        tags: [],
        definitionId: definition.id,
        instancePublication: {
          materialized: 'table',
          resultTarget: {
            schemaVersion: 'dvt-transform-result-target.v1',
            connectionRef: { ...ref.connectionRef, provider: 'postgres' },
            schema,
            relation,
          },
        },
        instanceSource: { nodeId, columns: { customer: column } },
      }
    );
  }
  return buildScenarioDraft({ ...draft, nodes, nodePositions });
}

const picker = '[data-slot="canvas-preview-output-choices"] [aria-haspopup="dialog"]';
const limit = '[data-slot="flow-publication-limit"]';
const previewModal = '[data-testid="plan-preview-modal"]';

function selectOutputs(): void {
  cy.get(picker).click();
  cy.get('[role="dialog"]').within(() => {
    for (const { name } of outputs) cy.contains('label', name).click();
    cy.get(limit).should('have.value', '1');
    cy.contains('button', 'View plan').click();
  });
  cy.get('[data-slot="canvas-plan-scope"]').should('be.visible');
  cy.get('[data-slot="shell-run-command"]').should('be.disabled');
}

function reviewParallelLimit(): void {
  cy.get(previewModal).contains('button', 'Close').click();
  cy.get(previewModal).should('not.exist');
  cy.get(picker).click();
  cy.get(limit).select('2');
  cy.get('[role="dialog"]').contains('button', 'Cancel').click();
  cy.get('[data-slot="shell-run-command"]').should('be.enabled');
  cy.get(picker).click();
  cy.get(limit).should('have.value', '1').select('2');
  cy.get('[role="dialog"]').contains('button', 'View plan').click();
  cy.get('[data-slot="canvas-plan-scope"]').should('contain.text', 'Concurrent publications');
  cy.get('[data-slot="shell-run-command"]').should('be.disabled');
}

type PreviewStep = Readonly<{ stepId: string; stepTypeConfig: unknown }>;
function assertPlan(
  { request, response }: Interception,
  revision: string,
  maxParallel: number
): string {
  expect(request.body).not.to.have.property('graphSource');
  expect(request.body.selection).to.deep.equal({ mode: 'upstream', nodeIds: roots });
  expect(request.body.concurrency).to.deep.equal(
    maxParallel === 1 ? { kind: 'sequential' } : { kind: 'bounded', maxParallel }
  );
  expect(response?.statusCode, JSON.stringify(response?.body?.rejection)).to.equal(200);
  const { plan, planRef, persisted } = response!.body;
  expect(planRef.sha256).to.match(/^[a-f0-9]{64}$/);
  expect(persisted.canonicalPlanSha256).to.match(/^[a-f0-9]{64}$/);
  expect(persisted.planRecordId).to.equal(plan.metadata.planId);
  expect(planRef.planId).to.equal(plan.metadata.planId);
  const steps: PreviewStep[] = plan.steps;
  expect(steps.map((step) => step.stepId)).to.deep.equal(roots);
  for (const step of steps) {
    const workload = DvtOperationalRunWorkloadV1Schema.parse(step.stepTypeConfig);
    const output = outputs.find(({ id }) => id === step.stepId)!;
    expect(workload.concurrency).to.deep.equal({ maxInFlight: maxParallel });
    expect(workload.graph.draftRevision).to.equal(revision);
    expect(workload.targetProjection.sourceSchemas.map((source) => source.table)).to.deep.equal([
      output.table,
    ]);
    expect(workload.output).to.deep.include({ nodeId: output.id });
  }
  return planRef.sha256;
}

function checkEvents(runId: string): void {
  readLiveRunEvents(runId).then(({ body }) => {
    const { items } = body as { items: { stepId: string; eventType: string; runSeq: number }[] };
    for (const kind of ['StepStarted', 'StepCompleted']) {
      const steps = items
        .filter((event) => event.eventType === kind)
        .sort((a, b) => a.runSeq - b.runSeq);
      expect(
        steps.map((step) => step.stepId),
        kind
      ).to.deep.equal(roots);
    }
  });
}

function reopenResults(runId: string, sha: string): void {
  cy.location('pathname', { timeout: 20_000 }).should('equal', '/runs/' + runId);
  cy.get('[data-slot="run-detail-status"]', { timeout: 30_000 }).should('have.text', 'completed');
  cy.reload();
  cy.get('[data-slot="run-result-tab"]').click();
  cy.get('[data-slot="run-publication"]').should('have.length', outputs.length);
  cy.intercept('GET', '**/source-data-sample?*').as('publicationSample');
  readLiveRunSnapshot(runId).then(({ body }) => {
    expect(body).not.to.have.property('publication');
    const receipts = DvtPostgresPublicationsSchema.parse(
      (body as { publications: unknown }).publications
    );
    expect(receipts.map((item) => item.publication.nodeId).sort()).to.deep.equal(roots);
    for (const { id, relation, values } of outputs) {
      const receipt = receipts.find((item) => item.publication.nodeId === id)!;
      expect(receipt.plan.sha256).to.equal(sha);
      expect(receipt.rowsWritten).to.equal(values.length);
      expect(receipt.rowsInTarget).to.equal(values.length);
      expect(receipt.target).to.include({ schema: liveTargetSchema(), relation });
      const { token } = receipt.publication;
      cy.get(
        `[data-slot="run-publication"][aria-label="${liveTargetSchema()}.${relation}"]`
      ).within(() => {
        cy.get('[data-slot="run-dvt-publication-token"]').should('have.text', token);
        readPublicationRows(
          token,
          values.map((v) => [v]),
          ['customer']
        );
      });
    }
  });
  checkEvents(runId);
}

function preview(revision: string, maxParallel: number): Cypress.Chainable<string> {
  clickPreviewExecutionPlan();
  cy.get(previewModal, { timeout: 30_000 })
    .should('be.visible')
    .and('contain.text', 'Concurrency ' + maxParallel);
  cy.get('[data-slot="plan-preview-start-run"]').should('be.enabled');
  return cy
    .wait('@flowPlan', { timeout: 30_000 })
    .then((exchange) => assertPlan(exchange, revision, maxParallel));
}

function startReviewedPlan(sha: string): void {
  submitPublicationRun(resolveLiveWorkspaceSession(), false).then((runId) => {
    cy.get('@publicationStart').then((start) => {
      const { request } = start as unknown as Interception;
      expect(request.body.planRef.sha256).to.equal(sha);
      expect(request.body.selection).to.deep.equal({ mode: 'explicit', nodeIds: roots });
    });
    reopenResults(runId, sha);
  });
  cy.get('@publicationStart.all').should('have.length', 1);
}

function visitFlow(): Cypress.Chainable<string> {
  if (!hasLiveProtectedRuntimeEnv())
    throw new Error('Protected Flow proof requires live credentials.');
  resetE2eApiStubs();
  cy.viewport(1440, 900);
  return seedLiveSelectedClosureDraft({ draft: savedFlow() }).then((revision) => {
    visitWithLiveWorkspaceSession('/canvas', {
      onBeforeLoad(window) {
        window.localStorage.setItem(
          APPLICATION_LANGUAGE_STORAGE_KEY,
          JSON.stringify({ state: { language: 'en' }, version: 0 })
        );
      },
    });
    cy.intercept('POST', '**/plans/preview').as('flowPlan');
    return cy.wrap(revision);
  });
}

function requirementCheckbox(): Cypress.Chainable<JQuery<HTMLElement>> {
  getVisibleCanvasNode('countries').click('topLeft');
  cy.get('[data-slot="canvas-node-workbench-tab-general"]').click();
  return cy
    .contains('label', 'Ordered products', { timeout: 20000 })
    .find('input[type="checkbox"]');
}

function checkSavedRequirement(required: boolean): void {
  readLiveGraphDraft().then(({ body }) => {
    const { record } = body as { record: { draft: WorkspaceGraphAuthoringDraft } };
    const rules = record.draft.canvas.publicationRequirements;
    expect(rules).to.deep.equal(
      required ? [{ publicationId: 'countries', requires: ['products'] }] : undefined
    );
  });
}

function previewWithRequirement(): void {
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
  getVisibleCanvasNode('countries').find('[data-slot="canvas-output-plan"]').click();
  cy.get('[data-slot="canvas-plan-scope"]')
    .contains('button', 'Add Ordered products to the run')
    .click();
  clickPreviewExecutionPlan();
  cy.wait('@flowPlan', { timeout: 30000 }).then(({ request, response }) => {
    expect(request.body.selection).to.deep.equal({
      mode: 'upstream',
      nodeIds: ['countries', 'products'],
    });
    expect(response?.statusCode).to.equal(200);
    const [first, second] = response!.body.plan.steps;
    expect(first.stepId).to.equal('products');
    expect(second.stepId).to.equal('countries');
    expect(second.dependsOn).to.deep.equal(['products']);
    const workload = DvtOperationalRunWorkloadV1Schema.parse(second.stepTypeConfig);
    expect(workload.requiredPublications).to.deep.equal(['products']);
    expect(workload.targetProjection.sourceSchemas.map((source) => source.table)).to.deep.equal([
      'client',
    ]);
  });
  cy.get(previewModal).contains('button', 'Close').click();
}

function stageSelector(): Cypress.Chainable<JQuery<HTMLSelectElement>> {
  return cy.contains('label', 'Publication stage', { timeout: 20000 }).find('select');
}

function openStage(id: string): void {
  getVisibleCanvasNode(id).click('topLeft');
  cy.get('[data-slot="canvas-node-workbench-tab-general"]').click();
}

function assignStage(id: 'products' | 'countries', stage: 0 | 1 | 2): void {
  openStage(id);
  stageSelector().select(String(stage));
  stageSelector().should('have.value', String(stage));
}

describe('Protected Flow publications', () => {
  it('saves the stage order, reloads it and removes the barrier without creating a fixed rule', () => {
    visitFlow();
    assignStage('products', 1);
    cy.get('[data-slot="canvas-node-workbench-close"]').click();
    assignStage('countries', 2);
    cy.reload();
    openStage('countries');
    stageSelector().should('have.value', '2');
    previewWithRequirement();
    cy.get('[data-slot="shell-run-command"]').should('be.enabled');
    assignStage('countries', 0);
    checkSavedRequirement(false);
    readLiveGraphDraft().then(({ body }) => {
      const { record } = body as { record: { draft: WorkspaceGraphAuthoringDraft } };
      expect(record.draft.canvas.publicationStages).to.deep.equal([['products']]);
    });
  });
  it('persists an independent requirement, reloads it and reviews both outputs before removing it', () => {
    visitFlow();
    requirementCheckbox().should('be.enabled').check();
    cy.contains('label', 'Ordered products').find('input').should('be.checked');
    checkSavedRequirement(true);
    cy.reload();
    requirementCheckbox().should('be.checked');
    previewWithRequirement();
    requirementCheckbox().should('be.enabled').uncheck();
    cy.contains('label', 'Ordered products').find('input').should('not.be.checked');
    checkSavedRequirement(false);
  });
  it('starts one sequential Run and reopens three physical outputs', () => {
    visitFlow().then((revision) => {
      selectOutputs();
      preview(revision, 1).then(startReviewedPlan);
      cy.get('@flowPlan.all').should('have.length', 1);
    });
  });

  it('requires a new plan for the same roots after changing only the publication limit', () => {
    visitFlow().then((revision) => {
      selectOutputs();
      preview(revision, 1).then((sequential) => {
        reviewParallelLimit();
        preview(revision, 2).then((parallel) => {
          expect(parallel).not.to.equal(sequential);
          startReviewedPlan(parallel);
        });
      });
      cy.get('@flowPlan.all').should('have.length', 2);
    });
  });
});
