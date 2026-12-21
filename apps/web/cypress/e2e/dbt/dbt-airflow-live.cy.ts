/** Hand a protected Flow preview to Apache Airflow and reopen the same dbt Run in Raven. */
import { parsePlanPreviewPersistResponse } from '@dvt/contracts';

import { mapPreviewPayloadToUi } from '../../../src/app/services/plans/planViewMapper';
import { collectPlanSelection } from '../../../src/app/views/canvas/canvasRunSelection';
import type { AirflowReceipt } from '../../node/dbtAirflowReceipt';
import {
  inspectCommandRun,
  previewDbtCommand,
  readCommandReceipt,
} from '../../support/dbtFileProjection/commandRun';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import {
  adoptLiveDbtProjectFileAuthority,
  replaceLiveWorkspaceFile,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveRunIds,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';

const root = 'airflow_revenue';
const canvas = 'airflow-revenue';
const resourceId = 'model.airflow_revenue.revenue';
const schema = String(Cypress.env('postgresTargetSchema'));
const file = root + '/models/revenue.sql';
const model = `{{ config(materialized='table') }}
select sum(cast(amount * 100 as bigint)) as revenue_cents from {{ source('raw','orders') }}`;
const files = {
  [root + '/dbt_project.yml']:
    "name: airflow_revenue\nversion: '1.0.0'\nconfig-version: 2\nprofile: dvt_live_proof\n",
  [root + '/models/sources.yml']:
    'version: 2\nsources:\n  - name: raw\n    schema: raw\n    tables:\n      - name: orders\n',
  [file]: model,
};

function orchestrate(): Cypress.Chainable<AirflowReceipt> {
  previewDbtCommand({ root, canvas, operation: { command: 'build', resourceId } });
  return cy.wait('@preview', { responseTimeout: 120_000 }).then(({ response }) => {
    expect(response?.statusCode).to.equal(200);
    const preview = parsePlanPreviewPersistResponse(response?.body);
    const { planRef, provenance, persisted } = preview;
    if (provenance?.kind !== 'dbt-project-files') throw new Error('Expected file authority');
    const selection = collectPlanSelection(mapPreviewPayloadToUi(preview));
    return cy
      .task<AirflowReceipt>(
        'runDbtAirflow',
        { planRef, selection },
        { log: false, timeout: 240_000 }
      )
      .then((receipt) => {
        expect(receipt.planDigest).to.equal(persisted.canonicalPlanSha256);
        expect(receipt.fileDigest).to.equal(provenance.contentSetSha256);
        return receipt;
      });
  });
}

function openModel(path: string): void {
  cy.get('a[href="' + path + '?tab=models"]')
    .scrollIntoView()
    .should('be.visible')
    .click();
  cy.location('pathname', { timeout: 30_000 }).should('equal', '/canvas');
  cy.location('search').should((search) => {
    const params = new URLSearchParams(search);
    expect(params.get('model')).to.equal(resourceId);
    expect(params.get('canvasId')).to.equal(canvas);
    expect(params.get('projectRoot')).to.equal(root);
    expect(params.get('fromRun')).to.equal(path.slice('/runs/'.length));
  });
  cy.get('[data-slot="workspace-file-code-editor"]', { timeout: 45_000 })
    .should('be.visible')
    .and('have.attr', 'data-file-path', file);
  cy.get('[data-slot="model-origin-result"]').should('be.visible').click();
  cy.location('pathname').should('equal', path);
}

function inspect(receipt: AirflowReceipt, failed: boolean): void {
  expect(receipt.status).to.equal(failed ? 'FAILED' : 'COMPLETED');
  expect(receipt.dagState).to.equal(failed ? 'failed' : 'success');
  const path = '/runs/' + receipt.runId;
  visitWithLiveWorkspaceSession(path);
  inspectCommandRun(path, [resourceId], failed ? 'DBT_CLI_EXIT_NON_ZERO' : undefined);
  readCommandReceipt({
    step: resourceId,
    command: 'build',
    failed,
    check: (evidence) => {
      expect(evidence.observations.result?.status).to.equal(failed ? 'error' : 'success');
    },
  });
  cy.contains('[data-slot="run-detail-tabs"] [role="tab"]', /^(Procedencia|Provenance)$/u).click();
  cy.get('[data-slot="run-dbt-file-revision"]')
    .scrollIntoView()
    .should('be.visible')
    .and('have.text', receipt.fileDigest);
  verifyWarehouse('select revenue_cents::text from ' + schema + '.revenue', [['43625']]);
  openModel(path);
}

function exercise(failed: boolean): void {
  readLiveRunIds().then((before) => {
    orchestrate().then((receipt) => {
      readLiveRunIds().then((after) => {
        expect(after.filter((id) => !before.includes(id))).to.deep.equal([receipt.runId]);
      });
      inspect(receipt, failed);
      cy.wrap(receipt).as(failed ? 'failed' : 'published', { type: 'static' });
    });
  });
}

describe('Protected Raven dbt plan with a retrying Airflow DAG', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }
    expect(schema).to.match(/^dvt_live_selected_closure_\d+_\d+$/u);
    return seedLiveWorkspaceFiles(files).then(() => adoptLiveDbtProjectFileAuthority(root, canvas));
  });

  it('recovers exactly one Run per DAG and preserves the successful table after dbt fails', () => {
    cy.intercept('POST', '**/plans/preview*').as('preview');
    cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
    cy.intercept('POST', '**/runs/start').as('browserStart');
    exercise(false);
    replaceLiveWorkspaceFile(file, model.replace('amount * 100', "amount::text || 'oops'"));
    exercise(true);
    cy.get<AirflowReceipt>('@published').then((first) => {
      cy.get<AirflowReceipt>('@failed').then((second) => {
        expect(second.runId).not.to.equal(first.runId);
        expect(second.dagRunId).not.to.equal(first.dagRunId);
        expect(second.fileDigest).not.to.equal(first.fileDigest);
      });
    });
    cy.get('@preview.all').should('have.length', 2);
    cy.get('@browserStart.all').should('have.length', 0);
  });
});
