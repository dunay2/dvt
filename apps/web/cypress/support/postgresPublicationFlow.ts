/** Configure, submit and verify one PostgreSQL publication through the protected UI. */
import {
  DvtPostgresPublicationsSchema,
  SourceDataSampleResponseSchema,
  WorkspaceGraphAuthoringDraftSchema,
  type DvtPostgresPublicationEvidence,
  type SourceDataSampleResponse,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';

import { clickPreviewExecutionPlan, selectCanvasClosure } from './canvasExecutionSelection';
import { readLiveGraphDraft } from './liveProtectedRuntime';
import { assertModelDraftIsDurable } from './modelPersistence';
import { openWorkbenchModel, openWorkbenchProperties } from './relationalWorkbench/navigation';
import { submitPublicationRun } from './startRunReceiptReplay';

export type PublicationWorkspace = Readonly<{
  scope: WorkspaceGraphDraftScope;
  modelId: string;
  connectionId: string;
}>;
type PublicationRequest = Pick<PublicationWorkspace, 'modelId' | 'scope'> &
  Readonly<{ loseReceipt?: boolean; rowsWritten: number }>;

export function liveTargetSchema(): string {
  const schema: unknown = Cypress.env('postgresTargetSchema');
  if (typeof schema !== 'string' || !schema.trim())
    throw new Error('Cypress env postgresTargetSchema is required for publication proof.');
  return schema.trim();
}

export function configurePublicationTable(
  { scope, modelId, connectionId }: PublicationWorkspace,
  { schema: targetSchema, relation }: Readonly<{ schema: string; relation: string }>
): void {
  openWorkbenchProperties(modelId);
  cy.get('select[name="dvt-transform-materialization"]').select('table');
  cy.get('select[name="dvt-transform-result-connection"]').select(connectionId);
  cy.get('input[name="dvt-transform-result-schema"]').clear().type(targetSchema);
  cy.get('input[name="dvt-transform-result-relation"]').clear().type(relation);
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
        relation,
      },
    });
  });
}

export function runPublicationModel({
  modelId,
  scope,
  rowsWritten,
  loseReceipt = false,
}: PublicationRequest): Cypress.Chainable<{
  runId: string;
  evidence: DvtPostgresPublicationEvidence;
}> {
  let planSha = '';
  cy.intercept('POST', '**/plans/preview').as('publicationPreview');
  selectCanvasClosure([modelId]);
  clickPreviewExecutionPlan();
  cy.wait('@publicationPreview', { timeout: 30_000 }).then(({ request, response }) => {
    expect(request.body).not.to.have.property('graphSource');
    expect(request.body.selection).to.deep.equal({ mode: 'upstream', nodeIds: [modelId] });
    expect(response?.statusCode, response?.body?.cause).to.equal(200);
    planSha = response!.body.planRef.sha256;
    expect(planSha).to.match(/^[a-f0-9]{64}$/);
  });
  let expectedRunId: string;
  submitPublicationRun(scope, loseReceipt).then((runId) => {
    expectedRunId = runId;
  });
  return cy
    .location('pathname', { timeout: 20_000 })
    .should('match', /^\/runs\/[^/]+$/)
    .then((pathname) => {
      const runId = pathname.split('/').pop()!;
      expect(runId).to.equal(expectedRunId);
      cy.get('[data-slot="run-detail-status"]', { timeout: 30_000 })
        .should('be.visible')
        .and('have.text', 'completed');
      return cy
        .request({
          url: `${String(Cypress.env('apiBaseUrl'))}/runs/${runId}?${new URLSearchParams({ ...scope })}`,
          auth: { bearer: String(Cypress.env('apiBearerToken')) },
        })
        .then(({ status, body }) => {
          expect(status).to.equal(200);
          expect(body).not.to.have.property('publication');
          const receipts = DvtPostgresPublicationsSchema.parse(body.publications);
          expect(receipts).to.have.length(1);
          const evidence = receipts[0]!;
          expect(evidence.publication.nodeId).to.equal(modelId);
          expect(evidence.plan.sha256).to.equal(planSha);
          expect(evidence.environmentId).to.equal(scope.environmentId);
          expect(evidence.rowsWritten).to.equal(rowsWritten);
          return { runId, evidence };
        });
    });
}

/** Read the real saved state after Apply; never intercept or fabricate a draft acknowledgement. */
export function waitForPublicationConfig(
  scope: WorkspaceGraphDraftScope,
  nodeId: string,
  expected: Readonly<Record<string, unknown>>,
  attempt = 0
): Cypress.Chainable<Cypress.Response<unknown>> {
  return readLiveGraphDraft(scope).then((response) => {
    const { status, body } = response;
    expect(status).to.equal(200);
    const draft = WorkspaceGraphAuthoringDraftSchema.parse(
      (body as { record: { draft: unknown } }).record.draft
    );
    const config = draft.nodes.find((node) => node.id === nodeId)?.metadata?.config;
    const hasConfig = config !== null && typeof config === 'object';
    if (hasConfig && Cypress._.isMatch(config, expected)) {
      return cy.wrap(response, { log: false });
    }
    if (attempt >= 40)
      throw new Error(`Publication configuration was not persisted for ${nodeId}.`);
    return cy.wait(250).then(() => waitForPublicationConfig(scope, nodeId, expected, attempt + 1));
  });
}

export function loadPublicationRows(
  token: string,
  rows: readonly (readonly (string | null)[])[],
  expectedColumns: readonly string[]
): Cypress.Chainable<SourceDataSampleResponse> {
  cy.get('[data-slot="run-result-tab"]').click();
  return readPublicationRows(token, rows, expectedColumns);
}

export function readPublicationRows(
  token: string,
  rows: readonly (readonly (string | null)[])[],
  expectedColumns: readonly string[]
): Cypress.Chainable<SourceDataSampleResponse> {
  let sample: SourceDataSampleResponse;
  cy.get('[data-slot="run-publication-sample-load"]').should('be.enabled').click();
  cy.wait('@publicationSample', { timeout: 30_000 }).then(({ request, response }) => {
    expect(new URL(request.url).searchParams.get('expectedPublicationToken')).to.equal(token);
    expect(response?.statusCode).to.equal(200);
    sample = SourceDataSampleResponseSchema.parse(response!.body);
    expect(sample.truncated).to.equal(false);
    expect(sample.columns.map((column) => column.name)).to.deep.equal(expectedColumns);
    expect(sample.rows.map((row) => row.values)).to.have.deep.members(rows);
  });
  cy.get('[data-slot="run-publication-sample"] table')
    .should('be.visible')
    .find('tbody tr')
    .should(($rows) => {
      const rendered = [...$rows].map((row) =>
        [...row.querySelectorAll('td span[data-null]')].map((cell) =>
          cell.getAttribute('data-null') === 'true' ? null : cell.textContent
        )
      );
      expect(rendered).to.have.deep.members(rows);
    });
  return cy.then(() => sample);
}
