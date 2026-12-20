/** Prove a native dbt data test is diagnosable and both revisions remain in Runs. */
import {
  clickButtonNatively,
  clickPreviewExecutionPlan,
  selectCanvasClosure,
} from '../../support/canvasExecutionSelection';
import {
  visitObservedDbtProject,
  waitForCompletedDbtRun,
} from '../../support/dbtFileProjection/observedRun';
import {
  adoptLiveDbtProjectFileAuthority,
  replaceLiveWorkspaceFile,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import {
  hasLiveProtectedRuntimeEnv,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';

const PROJECT_ROOT = 'dbt-data-test';
const CANVAS_ID = 'dbt-data-test-files';
const MODEL_PATH = `${PROJECT_ROOT}/models/orders.sql`;
const MODEL_ID = 'model.data_test.orders';
const TEST_ID = 'test.data_test.positive_amount';
const FAILURE_MESSAGE = 'dbt test failure count: 1';
const RUN_PATH = /^\/runs\/[^/]+$/u;

const FILES = {
  [`${PROJECT_ROOT}/dbt_project.yml`]: `
name: data_test
version: '0.1.0'
config-version: 2
profile: dvt_live_proof
`,
  [MODEL_PATH]: 'select 1 as order_id, -10 as amount',
  [`${PROJECT_ROOT}/tests/positive_amount.sql`]:
    "select order_id, amount from {{ ref('orders') }} where amount < 0",
};

function runSelectedTest(): Cypress.Chainable<string> {
  visitObservedDbtProject(PROJECT_ROOT, CANVAS_ID, []);
  cy.get(`.react-flow__node[data-id="${TEST_ID}"]`, { timeout: 90_000 }).should('exist');
  selectCanvasClosure([TEST_ID]);
  clickPreviewExecutionPlan();
  cy.get('[data-testid="plan-preview-modal"]', { timeout: 90_000 })
    .should('be.visible')
    .within(() => {
      cy.get('[aria-label="Requested resources"]').should('have.text', TEST_ID);
      cy.get('[aria-label="Included dependencies"]').should('have.text', MODEL_ID);
    });
  clickButtonNatively('Start Run');
  return cy.location('pathname', { timeout: 30_000 }).should('match', RUN_PATH);
}

function expectFailedTestInRuns(): void {
  cy.contains('[data-slot="run-detail-status"]', /^(failed|fallida)$/iu, {
    timeout: 90_000,
  }).should('be.visible');
  cy.get('[data-slot="run-detail-diagnostics-tab"]').should('be.visible').click();
  cy.get('[data-slot="run-event-timeline-table"]')
    .contains('tr', FAILURE_MESSAGE, { timeout: 15_000 })
    .should('contain.text', TEST_ID)
    .and('contain.text', 'StepFailed');
  cy.contains('DBT_TEST_ASSERTION_FAILED').should('be.visible');
}

function inspectFailedModel(runPath: string): void {
  cy.get(`a[href="${runPath}?tab=models"]`)
    .should('be.visible')
    .and('have.attr', 'aria-label', 'Open model for run ' + runPath.slice('/runs/'.length));
  cy.get(`a[href="${runPath}?tab=models"]`).click();
  cy.location('pathname', { timeout: 30_000 }).should('equal', '/canvas');
  cy.location('search').should((search) => {
    const params = new URLSearchParams(search);
    expect(params.get('model')).to.equal(MODEL_ID);
    expect(params.get('projectRoot')).to.equal(PROJECT_ROOT);
    expect(params.get('canvasId')).to.equal(CANVAS_ID);
    expect(params.get('fromRun')).to.equal(runPath.slice('/runs/'.length));
  });
  cy.get('[data-slot="workspace-file-code-editor"]', { timeout: 45_000 })
    .should('be.visible')
    .and('have.attr', 'data-file-path', MODEL_PATH);
  cy.get('[data-slot="model-origin-result"]')
    .should('be.visible')
    .and('have.attr', 'href', runPath + '?tab=diagnostics');
  cy.get('[data-slot="model-origin-result"]').click();
  cy.location('pathname').should('equal', runPath);
  cy.location('search').should('equal', '?tab=diagnostics');
  cy.contains('[data-slot="run-event-timeline-table"] tr', FAILURE_MESSAGE).should(
    'contain.text',
    TEST_ID
  );
}

describe('dbt data test diagnostics live vertical', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }

    return seedLiveWorkspaceFiles(FILES).then(() =>
      adoptLiveDbtProjectFileAuthority(PROJECT_ROOT, CANVAS_ID)
    );
  });

  it('explains a failed test and preserves it when a corrected revision passes', () => {
    runSelectedTest().then((failedRunPath) => {
      expectFailedTestInRuns();
      cy.reload();
      expectFailedTestInRuns();
      inspectFailedModel(failedRunPath);
      replaceLiveWorkspaceFile(MODEL_PATH, 'select 1 as order_id, 10 as amount');
      runSelectedTest().then((passingRunPath) => {
        expect(passingRunPath).not.to.equal(failedRunPath);
        const runId = passingRunPath.slice('/runs/'.length);
        waitForCompletedDbtRun(runId);
      });

      visitWithLiveWorkspaceSession(failedRunPath);
      expectFailedTestInRuns();
    });
  });
});
