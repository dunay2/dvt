/** Lose the response after real admission and recover the same Run through the Preview dialog. */
import type { WorkspaceGraphDraftScope } from '@dvt/contracts';

export function submitPublicationRun(
  scope: WorkspaceGraphDraftScope,
  loseReceipt: boolean
): Cypress.Chainable<string> {
  if (loseReceipt) return startRunWithLostReceipt(scope);
  cy.intercept('POST', '**/runs/start').as('publicationStart');
  clickStartRun();
  return cy.wait('@publicationStart').then(({ response }) => {
    expect(response?.statusCode, response?.body?.error?.reason).to.equal(202);
    return response!.body.runId as string;
  });
}

function clickStartRun(): void {
  cy.get('[data-slot="plan-preview-start-run"]').should('be.enabled').click();
}

function startRunWithLostReceipt(scope: WorkspaceGraphDraftScope): Cypress.Chainable<string> {
  let admittedRunId: string;
  let originalKey: string | string[] | undefined;
  let originalBody: unknown;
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
  clickStartRun();
  cy.wait('@lostRunReceipt').its('response.statusCode').should('equal', 502);
  cy.intercept('POST', '**/runs/start').as('replayedRunReceipt');
  cy.get('[data-slot="plan-preview-start-run"]').should('have.text', 'Recover Run').click();
  cy.wait('@replayedRunReceipt').then(({ request, response }) => {
    expect(originalKey).to.match(/^start-run:/);
    expect(request.headers['idempotency-key']).to.equal(originalKey);
    expect(request.body).to.deep.equal(originalBody);
    expect(response?.statusCode).to.equal(202);
    expect(response?.body).to.include({ runId: admittedRunId, duplicate: true });
  });
  return cy.then(() => assertOnlyRun(scope, admittedRunId));
}

function assertOnlyRun(
  { tenantId, projectId, environmentId }: WorkspaceGraphDraftScope,
  runId: string
): Cypress.Chainable<string> {
  const query = new URLSearchParams({ tenantId, projectId, environmentId });
  return cy
    .request({
      url: `${String(Cypress.env('apiBaseUrl'))}/runs?${query}`,
      auth: { bearer: String(Cypress.env('apiBearerToken')) },
    })
    .then(({ body }) => {
      expect(body.items).to.have.length(1);
      expect(body.items[0].runId).to.equal(runId);
      return runId;
    });
}
