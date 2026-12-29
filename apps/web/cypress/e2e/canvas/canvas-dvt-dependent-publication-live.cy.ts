/** Validate three dependent publications through one reviewed and reopened protected Run. */
import { DvtOperationalRunWorkloadV1Schema, DvtPostgresPublicationsSchema } from '@dvt/contracts';
import type { Interception } from 'cypress/types/net-stubbing';

import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import { clickPreviewExecutionPlan } from '../../support/canvasExecutionSelection';
import {
  addConsolidation,
  islandOutputs,
  prepareIslands,
} from '../../support/dependentPublicationDraft';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveRunEvents,
  readLiveRunIds,
  readLiveRunSnapshot,
  resolveLiveWorkspaceSession,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import { liveTargetSchema, readPublicationRows } from '../../support/postgresPublicationFlow';
import { submitPublicationRun } from '../../support/startRunReceiptReplay';

const roots = ['gc', 'tf', 'total'];
const expectedTotals = new Map([
  ['gc', 90],
  ['tf', 120],
  ['total', 210],
]);

function review(revision: string, ids: readonly string[]): Cypress.Chainable<string> {
  visitWithLiveWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
    },
  });
  cy.intercept('POST', '**/plans/preview').as('flowPlan');
  cy.get('[data-slot="canvas-preview-output-choices"] [aria-haspopup="dialog"]').click();
  cy.get('[role="dialog"]').within(() => {
    for (const { id, name } of islandOutputs()) {
      if (ids.includes(id)) cy.contains('label', name).click();
    }
    cy.get('[data-slot="flow-publication-limit"]').select('2');
    cy.contains('button', 'View plan').click();
  });
  clickPreviewExecutionPlan();
  const modal = cy
    .get('[data-testid="plan-preview-modal"]', { timeout: 30000 })
    .should('be.visible');
  if (ids.includes('total')) modal.should('contain.text', 'Included dependencies · gc, tf');
  return cy
    .wait('@flowPlan', { timeout: 30000 })
    .then((exchange) => assertClosure(exchange, revision, ids));
}

function assertClosure(
  { request, response }: Interception,
  revision: string,
  ids: readonly string[]
): string {
  expect(request.body.selection).to.deep.equal({ mode: 'upstream', nodeIds: ids });
  expect(request.body.concurrency).to.deep.equal({ kind: 'bounded', maxParallel: 2 });
  expect(response?.statusCode, JSON.stringify(response?.body?.rejection)).to.equal(200);
  const { plan, planRef, persisted } = response!.body;
  expect(persisted.canonicalPlanSha256).to.match(/^[a-f0-9]{64}$/);
  expect(persisted.planRecordId).to.equal(plan.metadata.planId);
  expect(planRef.planId).to.equal(plan.metadata.planId);
  expect(planRef.sha256).to.match(/^[a-f0-9]{64}$/);
  const expected = ids.map((id) => [id, id === 'total' ? ['gc', 'tf'] : []]);
  expect(
    plan.steps.map((step: { stepId: string; dependsOn: string[] }) => [step.stepId, step.dependsOn])
  ).to.deep.equal(expected);
  for (const step of plan.steps) {
    const workload = DvtOperationalRunWorkloadV1Schema.parse(step.stepTypeConfig);
    expect(workload.graph.draftRevision).to.equal(revision);
    expect(workload.concurrency).to.deep.equal({ maxInFlight: 2 });
  }
  if (ids.includes('total')) {
    const inputs = DvtOperationalRunWorkloadV1Schema.parse(plan.steps[2].stepTypeConfig)
      .targetProjection.sourceSchemas;
    expect(inputs.map(({ schema, table }) => schema + '.' + table).sort()).to.deep.equal(
      ['sales_gc', 'sales_tf'].map((name) => liveTargetSchema() + '.' + name)
    );
  }
  return planRef.sha256 as string;
}

type StepEvent = { stepId: string; eventType: string; runSeq: number };

function checkOrder(runId: string): Cypress.Chainable<StepEvent[]> {
  return readLiveRunEvents(runId).then(({ body }) => {
    const { items } = body as { items: StepEvent[] };
    const starts = items
      .filter((e) => e.eventType === 'StepStarted')
      .sort((a, b) => a.runSeq - b.runSeq);
    const ends = items
      .filter((e) => e.eventType === 'StepCompleted')
      .sort((a, b) => a.runSeq - b.runSeq);
    expect(starts.map((e) => e.stepId)).to.deep.equal(roots);
    expect(ends.map((e) => e.stepId)).to.deep.equal(roots);
    expect(starts[2]!.runSeq).to.be.greaterThan(ends[1]!.runSeq);
    return [...starts, ...ends]
      .map(({ stepId, eventType, runSeq }) => ({ stepId, eventType, runSeq }))
      .sort((a, b) => a.runSeq - b.runSeq);
  });
}

function readOutputs({ runId, sha, revision }: Run): void {
  cy.reload();
  cy.get('[data-slot="run-result-tab"]').click();
  cy.get('[data-slot="run-publication"]').should('have.length', 3);
  cy.intercept('GET', '**/source-data-sample?*').as('publicationSample');
  readLiveRunSnapshot(runId).then(({ body }) => {
    const receipts = DvtPostgresPublicationsSchema.parse(
      (body as { publications: unknown }).publications
    );
    expect(receipts.map((item) => item.publication.nodeId).sort()).to.deep.equal(roots);
    for (const { id, relation, rows } of islandOutputs()) {
      const receipt = receipts.find((item) => item.publication.nodeId === id)!;
      expect(receipt.plan.sha256).to.equal(sha);
      expect(receipt.rowsInTarget).to.equal(rows.length);
      expect(receipt.rowsWritten).to.equal(rows.length);
      expect(receipt.target).to.include({ schema: liveTargetSchema(), relation });
      const { token } = receipt.publication;
      cy.get(
        `[data-slot="run-publication"][aria-label="${liveTargetSchema()}.${relation}"]`
      ).within(() => {
        cy.get('[data-slot="run-dvt-publication-token"]').should('have.text', token);
        readPublicationRows(token, rows, ['line_id', 'amount']).then((sample) => {
          const total = sample.rows.reduce((sum, row) => sum + Number(row.values[1]), 0);
          expect(total).to.equal(expectedTotals.get(id));
        });
      });
    }
    checkOrder(runId).then((events) => {
      const publications = receipts.map(
        ({ publication, rowsInTarget, rowsWritten, projection }) => ({
          publication,
          rowsInTarget,
          rowsWritten,
          sqlSha256: projection.sqlArtifact.sha256,
        })
      );
      cy.writeFile('../../.dvt/evidence/selected-closure/dependent-publication.json', {
        runId,
        revision,
        sha,
        publications,
        events,
      });
    });
  });
}

type Run = { runId: string; sha: string; revision: string };

function start(revision: string, ids: readonly string[]): Cypress.Chainable<Run> {
  return review(revision, ids).then((sha) =>
    submitPublicationRun(resolveLiveWorkspaceSession(), false).then((runId) => {
      cy.get('@publicationStart').then((start) => {
        const { request } = start as unknown as Interception;
        expect(request.body.planRef.sha256).to.equal(sha);
        expect(request.body.selection).to.deep.equal({ mode: 'explicit', nodeIds: ids });
      });
      cy.location('pathname', { timeout: 20000 }).should('equal', '/runs/' + runId);
      cy.get('[data-slot="run-detail-status"]', { timeout: 30000 }).should(
        'have.text',
        'completed'
      );
      return cy.wrap({ runId, sha, revision });
    })
  );
}

function reopenPrevious(previous: Run): void {
  visitWithLiveWorkspaceSession('/runs/' + previous.runId);
  cy.get('[data-slot="run-result-tab"]').click();
  cy.get('[data-slot="run-publication"]').should('have.length', 2);
  readLiveRunSnapshot(previous.runId).then(({ body }) => {
    const receipts = DvtPostgresPublicationsSchema.parse(
      (body as { publications: unknown }).publications
    );
    for (const receipt of receipts) {
      expect(receipt.plan.sha256).to.equal(previous.sha);
      cy.get('[data-slot="run-dvt-publication-token"]').should(
        'contain.text',
        receipt.publication.token
      );
    }
  });
}

function consolidate(previous: Run): void {
  cy.get('[data-slot="run-result-tab"]').click();
  cy.get('[data-slot="run-publication"]').should('have.length', 2);
  addConsolidation(previous.revision)
    .then((revision) => start(revision, roots))
    .then((run) => {
      expect(run.runId).not.to.equal(previous.runId);
      expect(run.sha).not.to.equal(previous.sha);
      cy.get('@admissions.all').should('have.length', 2);
      cy.get<string[]>('@initialRuns').then((initialRuns) => {
        readLiveRunIds().should('deep.equal', [...initialRuns, previous.runId, run.runId].sort());
      });
      readOutputs(run);
      reopenPrevious(previous);
    });
}

describe('Dependent Flow publication', () => {
  it('consolidates the confirmed island publications in a single Run', () => {
    if (!hasLiveProtectedRuntimeEnv())
      throw new Error('Protected Flow proof requires live credentials.');
    resetE2eApiStubs();
    cy.viewport(1440, 900);
    cy.intercept('POST', '**/runs/start').as('admissions');
    readLiveRunIds().as('initialRuns', { type: 'static' });
    prepareIslands()
      .then((revision) => start(revision, roots.slice(0, 2)))
      .then(consolidate);
  });
});
