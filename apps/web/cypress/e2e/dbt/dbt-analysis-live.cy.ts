/** Compile saved, independent analyses in Code against the real protected dbt workspace. */
import { CompiledDbtAnalysisSchema } from '@dvt/contracts';

import { visitObservedDbtProject } from '../../support/dbtFileProjection/observedRun';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import {
  adoptLiveDbtProjectFileAuthority,
  replaceLiveWorkspaceFile,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveRunIds,
  readLiveWorkspaceFile,
  waitForLiveWorkspaceFileContent,
} from '../../support/liveProtectedRuntime';

const root = 'sales_analysis';
const canvas = 'sales-analysis';
const schema = String(Cypress.env('postgresTargetSchema'));
const file = root + '/analyses/review.sql';
const parent = 'model.sales_analysis.stg_orders';
const analysis = 'analysis.sales_analysis.review';
const first = [
  "select {% for col in var('measures') %}",
  '  sum({{ cents(col) }}) as {{ col }}_cents{% if not loop.last %},{% endif %}',
  '{% endfor %}',
  "from {{ ref('stg_orders') }} where order_id > 10",
].join('\n');
const second = first.replace('> 10', '> 21');
const files = {
  [root + '/dbt_project.yml']:
    "name: sales_analysis\nversion: '1.0.0'\nconfig-version: 2\nprofile: dvt_live_proof\nvars:\n  measures: [amount, fee]\n",
  [root + '/models/sources.yml']:
    'version: 2\nsources:\n  - name: raw\n    schema: raw\n    tables:\n      - name: orders\n',
  [root + '/models/stg_orders.sql']:
    "select order_id, amount, 2 as fee from {{ source('raw','orders') }}",
  [root + '/macros/cents.sql']: '{% macro cents(col) %} ({{ col }} * 100) {% endmacro %}\n',
  [file]: first,
};

function openFile(): void {
  visitObservedDbtProject(root, canvas, []);
  cy.get('#app-loading-screen', { timeout: 90_000 }).should('not.exist');
  cy.get('[data-slot="shell-project-code-command"]', { timeout: 90_000 })
    .should('be.visible')
    .should('not.have.attr', 'aria-disabled', 'true')
    .click();
  cy.get('[data-slot="canvas-code-workspace-surface"]', { timeout: 90_000 })
    .should('be.visible')
    .within(() => {
      cy.get('[data-slot="code-workspace-file-entry"][data-workspace-path="' + file + '"]', {
        timeout: 60_000,
      })
        .scrollIntoView()
        .should('be.visible')
        .click();
    });
  cy.get('[data-slot="code-compile-analysis"]', { timeout: 90_000 }).should('be.enabled');
  cy.get('[data-slot="code-execute-model"]').should('not.exist');
}

function compile(): void {
  cy.get('[data-slot="code-compile-analysis"]').click();
}

function checkSuccess(minimum: number): void {
  compile();
  cy.wait('@compile', { responseTimeout: 120_000 }).then(({ request, response }) => {
    expect(response?.statusCode).to.equal(200);
    const receipt = CompiledDbtAnalysisSchema.parse(response?.body);
    expect(receipt.request).to.deep.equal(request.body);
    expect(receipt.request.uniqueId).to.equal(analysis);
    expect(receipt.dependencyUniqueIds).to.deep.equal([parent]);
    expect(receipt.compiledSql)
      .to.contain('amount * 100')
      .and.contain('fee * 100')
      .and.contain('stg_orders');
    readLiveWorkspaceFile(file)
      .its('body')
      .should('have.property', 'contentSha256', receipt.request.fileSha256);
  });
  cy.get('[data-slot="dbt-compiled-analysis"]')
    .should('be.visible')
    .and('contain.text', 'order_id > ' + minimum)
    .and('contain.text', 'amount_cents')
    .and('contain.text', 'fee_cents');
  cy.get('[role="dialog"]').should('contain.text', parent);
  cy.get('body').type('{esc}');
  cy.get('[data-slot="dbt-compiled-analysis"]').should('not.exist');
}

function checkWarehouse(): void {
  verifyWarehouse(
    "select table_name from information_schema.tables where table_schema='" +
      schema +
      "' and table_name in ('stg_orders','review')",
    []
  );
}

describe('dbt analysis files in Code', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }
    expect(schema).to.match(/^[a-zA-Z0-9_]+$/u);
    return seedLiveWorkspaceFiles(files).then(() => adoptLiveDbtProjectFileAuthority(root, canvas));
  });
  it('recovers two saved revisions and a compile failure without executing a plan', () => {
    cy.intercept('POST', '**/workspace/dbt/analysis/compile*').as('compile');
    cy.intercept('POST', '**/plans/preview*').as('preview');
    readLiveRunIds().as('initialRuns', { type: 'static' });
    checkWarehouse();
    openFile();
    checkSuccess(10);
    replaceLiveWorkspaceFile(
      file,
      "{% if execute %}{{ exceptions.raise_compiler_error('private compile detail') }}{% endif %}\n" +
        first
    );
    openFile();
    compile();
    cy.wait('@compile', { responseTimeout: 120_000 }).then(({ response }) => {
      expect(response?.statusCode).to.equal(422);
      expect(JSON.stringify(response?.body)).not.to.contain('private compile detail');
    });
    cy.get('[data-slot="code-analysis-commands"]').should('contain.text', 'could not be compiled');
    cy.get('[data-slot="dbt-compiled-analysis"]').should('not.exist');
    replaceLiveWorkspaceFile(file, second);
    openFile();
    checkSuccess(21);
    waitForLiveWorkspaceFileContent(file, second);
    checkWarehouse();
    cy.get('@preview.all').should('have.length', 0);
    cy.get('@compile.all').should('have.length', 3);
    cy.get('@initialRuns').then((initial) => readLiveRunIds().should('deep.equal', initial));
  });
});
