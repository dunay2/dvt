/** Validate native fixtures and exact historical receipts without publishing the model. */
import {
  clickButtonNatively,
  clickPreviewExecutionPlan,
  getVisibleCanvasNode,
  selectCanvasClosure,
} from '../../support/canvasExecutionSelection';
import {
  visitObservedDbtProject,
  waitForCompletedDbtRun,
  type LiveRunEvents,
} from '../../support/dbtFileProjection/observedRun';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import {
  adoptLiveDbtProjectFileAuthority,
  replaceLiveWorkspaceFile,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveRunEvents,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';

const ROOT = 'unit_checks';
const CANVAS = 'unit-check-files';
const MODEL = ROOT + '/models/check_amounts.sql';
const MODEL_ID = 'model.unit_checks.check_amounts';
const UNIT = 'unit_test.unit_checks.check_amounts.cents_from_price';

function model(factor: number): string {
  return `{{ config(materialized='table') }}
    select order_id, cast(amount * ${factor} as bigint) as cents from {{ source('raw','orders') }}`;
}

const FILES = {
  [ROOT + '/dbt_project.yml']: `
name: unit_checks
version: '1.0.0'
config-version: 2
profile: dvt_live_proof
`,
  [MODEL]: model(10),
  [ROOT + '/models/fixtures.yml']: `
version: 2
sources:
  - name: raw
    schema: raw
    tables:
      - name: orders
unit_tests:
  - name: cents_from_price
    model: check_amounts
    given:
      - input: source('raw','orders')
        rows:
          - {order_id: 2, amount: 10}
    expect:
      rows:
        - {order_id: 2, cents: 1000}
`,
};

function verifyNoPublication(): void {
  const schema = String(Cypress.env('postgresTargetSchema'));
  expect(schema).to.match(/^[a-zA-Z0-9_]+$/u);
  verifyWarehouse(
    `select table_name from information_schema.tables where table_schema='${schema}' and table_name='check_amounts'`,
    []
  );
}

function openTest(): void {
  visitObservedDbtProject(ROOT, CANVAS, []);
  cy.get(`.react-flow__node[data-id="${UNIT}"]`, { timeout: 90_000 }).should('exist');
  cy.get('.react-flow__controls-fitview').click();
  getVisibleCanvasNode(UNIT).find('[data-slot="graph-node-card-title"]').click();
  cy.get('[data-slot="canvas-node-workbench-tab-general"]').should('be.visible').click();
  cy.get('[data-slot="dbt-unit-test"]')
    .should('be.visible')
    .and('contain.text', 'Unit test')
    .and('contain.text', MODEL_ID)
    .and('contain.text', 'Inputs1')
    .and('contain.text', 'Expected rows1');
  cy.get('[data-slot="dbt-execution-target-binding"]')
    .should('contain.text', 'analysis')
    .and('contain.text', 'postgres / local-postgres-proof');
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
  cy.get('[data-slot="canvas-node-workbench-overlay"]').should('not.exist');
}

function runUnit(): Cypress.Chainable<string> {
  openTest();
  selectCanvasClosure([UNIT]);
  clickPreviewExecutionPlan();
  cy.get('[data-testid="plan-preview-modal"]', { timeout: 90_000 })
    .should('be.visible')
    .within(() => {
      cy.get('[aria-label="Requested resources"]').should('have.text', UNIT);
      cy.get('[aria-label="Included dependencies"]').should('have.text', 'None');
    });
  verifyNoPublication();
  clickButtonNatively('Start Run');
  return cy.location('pathname', { timeout: 30_000 }).should('match', /^\/runs\/[^/]+$/u);
}

function inspectUnit(
  path: string,
  result: 'fail' | 'pass',
  label = 'Unit test'
): Cypress.Chainable<string> {
  const runId = path.slice('/runs/'.length);
  if (result === 'pass') waitForCompletedDbtRun(runId);
  else
    cy.contains('[data-slot="run-detail-status"]', /^(failed|fallida)$/iu, {
      timeout: 90_000,
    }).should('be.visible');
  readLiveRunEvents(runId).then(({ body }) => {
    const ids = (body as LiveRunEvents).items?.map((row) => row.stepId).filter(Boolean);
    expect([...new Set(ids)]).to.deep.equal([UNIT]);
  });
  cy.get('[data-slot="run-detail-diagnostics-tab"]').should('be.visible').click();
  const timeline = '[data-slot="run-event-timeline-table"]';
  if (result === 'fail')
    cy.contains(timeline + ' tr', 'dbt test failure count: 1', { timeout: 15_000 }).should(
      'contain.text',
      UNIT
    );
  cy.get(timeline + ' [data-slot="open-dbt-evidence"]', { timeout: 15_000 })
    .should('have.length', 1)
    .click();
  cy.get('[data-slot="dbt-step-evidence"]')
    .should('be.visible')
    .and('contain.text', `dbt test · ${label}`)
    .and('contain.text', result);
  cy.get('[data-slot="open-dbt-failure-sample"]').should('not.exist');
  cy.press(Cypress.Keyboard.Keys.ESC);
  verifyNoPublication();
  return cy.wait('@stepEvidence').then(({ response }) => {
    const body = response?.body;
    expect(body.stepId).to.equal(UNIT);
    expect(body.command).to.equal('test');
    const { events, result: native, invocationId } = body.observations;
    expect(events.length).to.be.greaterThan(0);
    expect(native.status).to.equal(result);
    expect(native.rowsAffected).to.equal(2);
    expect(native.durationMs).to.be.greaterThan(0);
    expect(native.failures).to.equal(result === 'fail' ? 1 : 0);
    expect(invocationId).to.match(/^[a-f0-9-]{36}$/u);
    expect(JSON.stringify(body)).not.to.match(
      /postgres:\/\/|profiles\.yml|select order_id|storageUri|password|cents: 1000/iu
    );
    return JSON.stringify(body);
  });
}

describe('file-backed native unit tests', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }
    return seedLiveWorkspaceFiles(FILES).then(() => adoptLiveDbtProjectFileAuthority(ROOT, CANVAS));
  });

  it('keeps test lineage, fails then passes twice without materializing the model', () => {
    cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
    runUnit().then((failed) => {
      inspectUnit(failed, 'fail').as('failure', { type: 'static' });
      replaceLiveWorkspaceFile(MODEL, model(100));
      runUnit().then((first) => {
        expect(first).not.to.equal(failed);
        inspectUnit(first, 'pass');
        runUnit().then((second) => {
          expect(second).not.to.equal(first);
          inspectUnit(second, 'pass');
        });
      });
      visitWithLiveWorkspaceSession(failed, { language: 'es' });
      cy.get('@failure').then((previous) => {
        inspectUnit(failed, 'fail', 'Prueba unitaria').should('equal', previous);
      });
    });
  });
});
