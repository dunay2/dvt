/** Verify one admitted Run through both Code and Flow after discarding its real response. */
import type { WorkspaceGraphDraftScope } from '@dvt/contracts';

import { readLiveRunIds } from './liveProtectedRuntime';

const previewButton = '[data-slot="plan-preview-start-run"]';

export function submitPublicationRun(
  scope: WorkspaceGraphDraftScope,
  loseReceipt: boolean
): Cypress.Chainable<string> {
  if (loseReceipt) return startRunWithLostReceipt(scope, previewButton);
  cy.intercept('POST', '**/runs/start').as('publicationStart');
  clickStartRun(previewButton);
  return cy.wait('@publicationStart').then(({ response }) => {
    expect(response?.statusCode, response?.body?.error?.reason).to.equal(202);
    return response!.body.runId as string;
  });
}

function clickStartRun(selector: string): void {
  cy.get(selector).should('be.enabled').click();
}

export function startRunWithLostReceipt(
  scope: WorkspaceGraphDraftScope,
  selector: string,
  awaitAcceptedPlan?: () => void
): Cypress.Chainable<string> {
  let admittedRunId: string;
  let previousIds: string[];
  let originalKey: string | string[] | undefined;
  let originalBody: unknown;
  readLiveRunIds(scope).then((ids) => {
    previousIds = ids;
  });
  cy.intercept({ method: 'POST', url: '**/runs/start', times: 1 }, (request) => {
    originalKey = request.headers['idempotency-key'];
    originalBody = request.body;
    request.continue((response) => {
      expect(response.statusCode).to.equal(202);
      admittedRunId = response.body.runId;
      expect(admittedRunId).to.match(/^run_/);
      response.send({ statusCode: 502, body: 'Gateway lost the Run receipt' });
    });
  }).as('lostRunReceipt');
  clickStartRun(selector);
  // Code prepares the plan on click. Flow already has a reviewed plan.
  awaitAcceptedPlan?.();
  cy.wait('@lostRunReceipt', { requestTimeout: 120_000 })
    .its('response.statusCode')
    .should('equal', 502);
  cy.intercept('POST', '**/runs/start').as('replayedRunReceipt');
  cy.get(selector).should('have.text', 'Recover Run').and('be.enabled').click();
  cy.wait('@replayedRunReceipt').then(({ request, response }) => {
    expect(originalKey).to.match(/^start-run:/);
    expect(request.headers['idempotency-key']).to.equal(originalKey);
    expect(request.body).to.deep.equal(originalBody);
    expect(response?.statusCode).to.equal(202);
    expect(response?.body).to.include({ runId: admittedRunId, duplicate: true });
  });
  return readLiveRunIds(scope).then((ids) => {
    expect(ids).to.deep.equal([...previousIds, admittedRunId].sort());
    return admittedRunId;
  });
}
