/** Owns live execution fidelity: accepted plan -> Run evidence -> published PostgreSQL rows. */
import {
  DvtOperationalRunWorkloadV1Schema,
  KNOWN_STEP_KINDS,
  SourceObjectCatalogResponseSchema,
} from '@dvt/contracts';

import { clickPreviewExecutionPlan, selectCanvasClosure } from '../canvasExecutionSelection';
import {
  readLiveRunEvents,
  readLiveRunSnapshot,
  resolveLiveWorkspaceSession,
} from '../liveProtectedRuntime';

import { expectedColumns, expectedRows, modelId, resultRelation } from './fixture';

type PublishedResult = Readonly<{
  columns: readonly string[];
  rows: readonly (readonly unknown[])[];
  screenshot: string;
  resultRelation?: string;
}>;

function waitForCompletedRun(runId: string, attempt = 0): Cypress.Chainable<unknown> {
  return readLiveRunSnapshot(runId).then<unknown>((response) => {
    expect(response.status).to.equal(200);
    const status = String((response.body as { status: string }).status).toLowerCase();
    if (status === 'completed') return;
    if (status === 'failed' || status === 'cancelled') throw new Error(`Run ${runId}: ${status}`);
    if (attempt >= 60) throw new Error(`Run ${runId} did not complete within 30 seconds`);
    return cy.wait(500).then(() => waitForCompletedRun(runId, attempt + 1));
  });
}

export function executePersistedModel(
  semanticSha: string,
  expected: PublishedResult = {
    columns: expectedColumns,
    rows: expectedRows,
    screenshot: 'semantic-live-published-result',
  }
): void {
  previewModel(semanticSha).then((planSha) =>
    startRunAndVerifyPublication(planSha, expected.rows.length)
  );
  verifyPublishedRows(expected);
  cy.screenshot(expected.screenshot);
}

function previewModel(semanticSha: string): Cypress.Chainable<string> {
  cy.intercept('POST', '**/plans/preview').as('livePlan');
  selectCanvasClosure([modelId]);
  clickPreviewExecutionPlan();
  return cy.wait('@livePlan', { timeout: 30_000 }).then(({ request, response }) => {
    expect(request.body.selection).to.deep.equal({ mode: 'upstream', nodeIds: [modelId] });
    expect(response?.statusCode).to.equal(200);
    const preview = response!.body;
    expect(preview.plan.steps).to.have.length(1);
    expect(preview.plan.steps[0].kind).to.equal(KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD);
    const workload = DvtOperationalRunWorkloadV1Schema.parse(preview.plan.steps[0].stepTypeConfig);
    expect(workload.semantics[0]).to.deep.include({
      transformNodeId: modelId,
      semanticPlanSha256: semanticSha,
    });
    expect(workload.targetProjection.semanticPlanSha256).to.equal(semanticSha);
    expect(workload.output.disposition).to.equal('table');
    const planSha = preview.planRef.sha256;
    expect(planSha).to.match(/^[a-f0-9]{64}$/);
    return planSha;
  });
}

export function startRunAndVerifyPublication(planSha: string, rowCount: number): void {
  cy.get('[data-slot="plan-preview-start-run"]').should('be.enabled').click();
  cy.location('pathname', { timeout: 20_000 })
    .should('match', /^\/runs\/[^/]+$/)
    .then((pathname) => {
      const runId = pathname.split('/').pop()!;
      waitForCompletedRun(runId);
      readLiveRunEvents(runId).then((response) => {
        expect(response.status).to.equal(200);
        const events = response.body as {
          items: Array<{
            eventType: string;
            payload?: {
              resultEvidence?: {
                evidenceType?: string;
                plan?: { sha256?: string };
                rowsWritten?: number;
              };
            };
          }>;
        };
        const completed = events.items.filter((event) => event.eventType === 'StepCompleted');
        expect(completed).to.have.length(1);
        expect(completed[0]?.payload?.resultEvidence).to.deep.include({
          evidenceType: 'dvt-postgres-publication',
          rowsWritten: rowCount,
        });
        expect(completed[0]?.payload?.resultEvidence?.plan?.sha256).to.equal(planSha);
      });
    });
}

function verifyPublishedRows(expected: PublishedResult): void {
  const target = expected.resultRelation ?? resultRelation;
  cy.get('[data-slot="run-result-tab"]').click();
  cy.get('[data-slot="run-dvt-postgres-publication-card"]', { timeout: 30_000 }).should(
    'contain.text',
    target
  );
  const query = new URLSearchParams({
    ...resolveLiveWorkspaceSession(),
    kind: 'name-search',
    name: target,
  });
  cy.request({
    url: `${String(Cypress.env('apiBaseUrl'))}/workspace/warehouse/connections/local-postgres-proof/objects?${query}`,
    auth: { bearer: String(Cypress.env('apiBearerToken')) },
  })
    .then(({ status, body }) => {
      expect(status).to.equal(200);
      const catalog = SourceObjectCatalogResponseSchema.parse(body);
      if (catalog.kind !== 'object-page') throw new Error('Expected source object catalog page');
      expect(catalog.truncated).to.equal(false);
      const matches = catalog.objects.filter(
        ({ locator }) =>
          locator.kind === 'relation' &&
          locator.schema === String(Cypress.env('postgresTargetSchema')) &&
          locator.name === target
      );
      expect(matches).to.have.length(1);
      const sampleQuery = new URLSearchParams({
        ...resolveLiveWorkspaceSession(),
        objectId: matches[0]!.objectId,
        limit: '10',
      });
      return cy.request({
        url: `${String(Cypress.env('apiBaseUrl'))}/workspace/warehouse/connections/local-postgres-proof/source-data-sample?${sampleQuery}`,
        auth: { bearer: String(Cypress.env('apiBearerToken')) },
      });
    })
    .then(({ status, body }) => {
      expect(status).to.equal(200);
      expect(body.columns.map((column: { name: string }) => column.name)).to.deep.equal(
        expected.columns
      );
      // A published table has no inherent row order; ordering is asserted on the data-query rail.
      expect(body.rows.map((row: { values: unknown[] }) => row.values).sort()).to.deep.equal(
        [...expected.rows].sort()
      );
    });
}
