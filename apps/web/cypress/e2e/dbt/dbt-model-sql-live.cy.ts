/** Compile and inspect a saved model, reusing native parameters across real PostgreSQL Runs. */
import { parsePlanPreviewPersistResponse } from '@dvt/contracts';

import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import { inspectCommandRun, readCommandReceipt } from '../../support/dbtFileProjection/commandRun';
import { openDbtCodeFile } from '../../support/dbtFileProjection/observedRun';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import {
  adoptLiveDbtProjectFileAuthority,
  replaceLiveWorkspaceFile,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveRunIds,
  readLiveRunSnapshot,
  visitWithLiveWorkspaceSession,
  readLiveWorkspaceFile,
  resolveLiveWorkspaceSession,
  waitForLiveWorkspaceFileContent,
} from '../../support/liveProtectedRuntime';
import { startRunWithLostReceipt } from '../../support/startRunReceiptReplay';

const root = 'sales_preview';
const canvas = 'sales-preview';
const parent = 'model.sales_preview.stg_orders';
const report = 'model.sales_preview.costs';
const schema = String(Cypress.env('postgresTargetSchema'));
const file = root + '/models/costs.sql';
const model = `{{ config(materialized='table',meta={'dvt':{'run_parameters':[
 {'name':'include_fee','type':'boolean','defaultValue':true}
]}}) }}
{% set measures = ['amount','fee'] if var('include_fee', true) else ['amount'] %}
select order_id,
  {% for col in measures %}
    {{ cents(col) }} as {{ col }}_cents{% if not loop.last %},{% endif %}
  {% endfor %}
from {{ ref('stg_orders') }}`;
const files = {
  [root + '/dbt_project.yml']:
    "name: sales_preview\nversion: '1.0.0'\nconfig-version: 2\nprofile: dvt_live_proof\n",
  [root + '/models/sources.yml']:
    'version: 2\nsources:\n  - name: raw\n    schema: raw\n    tables:\n      - name: orders\n',
  [root + '/models/stg_orders.sql']:
    "select order_id, amount, 2 as fee from {{ source('raw','orders') }}",
  [root + '/macros/cents.sql']:
    '{% macro cents(col) %} cast({{ col }} * 100 as bigint) {% endmacro %}\n',
  [file]: model,
};
const reveal = '[data-slot="code-inspect-model-sql"]';
const compile = '[data-slot="code-compile-model"]';

function open(): void {
  openDbtCodeFile(root, canvas, file);
  cy.get(compile, { timeout: 90_000 }).should('be.enabled');
  cy.get(reveal).should('be.disabled');
}

function checkSql(fee: boolean): void {
  cy.get(reveal, { timeout: 90_000 }).should('be.enabled').click();
  cy.get('[role="dialog"]').should('contain.text', parent).and('contain.text', 'models/costs.sql');
  cy.get('[data-slot="dbt-compiled-model"]')
    .should('be.visible')
    .and('contain.text', 'stg_orders')
    .and('contain.text', 'amount * 100')
    .and(fee ? 'contain.text' : 'not.contain.text', 'fee_cents');
  cy.get('body').type('{esc}');
  cy.get('[role="dialog"]').should('not.exist');
  cy.get(reveal).should('be.focused');
}

function preview(fee: boolean): void {
  open();
  cy.get(compile).click();
  cy.get('[role="dialog"] select[name="include_fee"]').select(String(fee));
  cy.get('[role="dialog"] button[type="submit"]').click();
  cy.wait('@preview', { responseTimeout: 120_000 }).then(({ request, response }) => {
    expect(response?.statusCode).to.equal(200);
    expect(response?.headers['cache-control']).to.equal('no-store');
    const data = parsePlanPreviewPersistResponse(response?.body);
    const sql = data.dbtModelSql;
    if (!sql) throw new Error('Expected selected model SQL');
    expect(data.plan.steps.map((step) => step.stepId)).to.deep.equal([parent, report]);
    expect(sql.uniqueId).to.equal(report);
    expect(sql.dependencyUniqueIds).to.deep.equal([parent]);
    expect(sql.compiledSql).to.contain('amount * 100');
    expect(sql.fileSha256).to.equal(request.body.inspectDbtModel.fileSha256);
    expect(JSON.stringify(data.plan)).not.to.contain('amount * 100');
    readLiveWorkspaceFile(file)
      .its('body')
      .should('have.property', 'contentSha256', sql.fileSha256);
  });
  checkSql(fee);
  checkSql(fee);
}

type Attempt = 'recover' | 'success' | 'failed';

function checkRecordedRevision(path: string, outcome: Attempt, tab = 'Provenance'): void {
  cy.contains('[data-slot="run-detail-tabs"] [role="tab"]', tab).click();
  cy.get<string>(`@${outcome}Revision`).then((revision) => {
    cy.get('[data-slot="run-dbt-file-revision"]')
      .scrollIntoView()
      .should('be.visible')
      .and('have.text', revision);
    readLiveRunSnapshot(path.slice('/runs/'.length)).then(({ status, body }) => {
      expect(status).to.equal(200);
      expect(body)
        .to.have.nested.property('provenance.authoring')
        .that.deep.equals({ dbtProjectContentSetSha256: revision });
      expect(body).to.have.nested.property('modelSelection.modelIds').that.includes(report);
      expect(body)
        .to.have.nested.property('provenance.persistedPlan.canonicalPlanSha256')
        .that.does.not.equal(revision);
      expect(JSON.stringify(body)).not.to.match(
        /dbtVariablesJson|include_fee|credentialRef|vault:|executionTarget/iu
      );
    });
  });
}

function revisitFailedRun(): void {
  cy.get<string>('@failedPath').then((path) => {
    visitWithLiveWorkspaceSession(path, {
      onBeforeLoad(window) {
        window.localStorage.setItem(
          APPLICATION_LANGUAGE_STORAGE_KEY,
          JSON.stringify({ state: { language: 'es' }, version: 0 })
        );
      },
    });
    cy.contains('[data-slot="run-detail-status"]', /^Fallida$/iu, { timeout: 30_000 }).should(
      'be.visible'
    );
    checkRecordedRevision(path, 'failed', 'Procedencia');
  });
  cy.get<string>('@recoverRevision').then((first) => {
    cy.get('@successRevision').should('equal', first);
    cy.get('@failedRevision').should('not.equal', first);
  });
  cy.get<string[]>('@initialRuns').then((initial) =>
    readLiveRunIds().should('have.length', initial.length + 3)
  );
}

function requestRun(outcome: Attempt): void {
  const selector = '[data-slot="code-execute-model"]';
  if (outcome === 'recover') {
    startRunWithLostReceipt(resolveLiveWorkspaceSession(), selector, () => {
      recordAcceptedRevision(outcome);
    }).then((id) => {
      cy.get('[data-slot="code-model-commands"] a[href^="/runs/"]').should(
        'have.attr',
        'href',
        '/runs/' + id
      );
    });
    return;
  }
  cy.get(selector).should('be.enabled').click();
  recordAcceptedRevision(outcome);
}

function recordAcceptedRevision(outcome: Attempt): void {
  cy.wait('@preview', { responseTimeout: 120_000 })
    .then(({ request, response }) => {
      expect(response?.statusCode).to.equal(200);
      expect(request.body).not.to.have.property('inspectDbtModel');
      expect(response?.body).not.to.have.property('dbtModelSql');
      const { provenance } = parsePlanPreviewPersistResponse(response?.body);
      if (provenance?.kind !== 'dbt-project-files')
        throw new Error('Expected file authority on accepted plan');
      return provenance.contentSetSha256;
    })
    .as(outcome + 'Revision', { type: 'static' });
}

function checkModelReceipt(failed: boolean): void {
  readCommandReceipt({
    step: report,
    command: 'run',
    failed,
    check: (evidence) => {
      expect(evidence.observations.result?.status).to.equal(failed ? 'error' : 'success');
      expect(evidence.observations.events.map((item) => item.name)).to.include('LogModelResult');
      expect(JSON.stringify(evidence)).not.to.match(/include_fee|fee_cents|amount_cents|oops/iu);
      if (!failed) expect(evidence.observations.result?.rowsAffected).to.equal(3);
    },
  });
}

function inspectModelRun(path: string, outcome: Attempt): void {
  const failed = outcome === 'failed';
  inspectCommandRun(path, [parent, report], failed ? 'DBT_CLI_EXIT_NON_ZERO' : undefined);
  readCommandReceipt({ step: parent, command: 'run' });
  checkModelReceipt(failed);
  if (failed) cy.wrap(path).as('failedPath', { type: 'static' });
  checkRecordedRevision(path, outcome);
}

function execute(outcome: Attempt = 'success'): void {
  requestRun(outcome);
  cy.get('[data-slot="code-model-commands"] a[href^="/runs/"]', { timeout: 90_000 }).click();
  cy.location('pathname', { timeout: 30_000 })
    .should('match', /^\/runs\/[^/]+$/u)
    .then((path) => inspectModelRun(path, outcome));
}

function published(fee: boolean): void {
  const extra = fee ? ', fee_cents::text' : '';
  verifyWarehouse(
    'select order_id, amount_cents::text' + extra + ' from ' + schema + '.costs order by order_id',
    ['12550', '9800', '21275'].map((value, index) => [
      String(index + 1),
      value,
      ...(fee ? ['200'] : []),
    ])
  );
  if (!fee)
    verifyWarehouse(
      "select column_name from information_schema.columns where table_schema='" +
        schema +
        "' and table_name='costs' and column_name='fee_cents'",
      []
    );
}

describe('Model SQL from Code and the active dbt profile', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }
    expect(schema).to.match(/^[a-zA-Z0-9_]+$/u);
    return seedLiveWorkspaceFiles(files).then(() => adoptLiveDbtProjectFileAuthority(root, canvas));
  });
  it('keeps inspected and executed revisions separate through two successes and a failed replacement', () => {
    cy.intercept('POST', '**/plans/preview*').as('preview');
    cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
    readLiveRunIds().as('initialRuns', { type: 'static' });
    preview(true);
    cy.get('@preview.all').should('have.length', 1);
    cy.get('@initialRuns').then((initial) => readLiveRunIds().should('deep.equal', initial));
    verifyWarehouse(
      "select table_name from information_schema.tables where table_schema='" +
        schema +
        "' and table_name in ('stg_orders','costs')",
      []
    );
    execute('recover');
    cy.get('@preview.all').should('have.length', 2);
    published(true);
    preview(false);
    published(true);
    execute();
    published(false);
    const broken = model.replace(
      'select order_id,',
      "select cast(order_id||'oops' as bigint) as order_id,"
    );
    replaceLiveWorkspaceFile(file, broken);
    preview(true);
    published(false);
    execute('failed');
    published(false);
    replaceLiveWorkspaceFile(file, model);
    open();
    waitForLiveWorkspaceFileContent({ path: file, expectedContent: model });
    revisitFailedRun();
    cy.get('@preview.all').should('have.length', 6);
  });
});
