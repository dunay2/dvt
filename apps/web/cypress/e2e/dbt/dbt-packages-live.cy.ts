/** Install reviewed local macros twice and run the actual file revision on PostgreSQL. */
import { DbtProjectPackagesReceiptSchema } from '@dvt/contracts';

import {
  inspectCommandRun,
  readCommandReceipt,
  submitDbtCommand,
} from '../../support/dbtFileProjection/commandRun';
import { openDbtImport, validateAndImport } from '../../support/dbtFileProjection/projectImport';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import { replaceLiveWorkspaceFile, seedLiveWorkspaceFiles } from '../../support/dbtProjectLive';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveWorkspaceFile,
  waitForLiveWorkspaceFileContent,
} from '../../support/liveProtectedRuntime';

const root = 'sales_macros';
const canvas = 'sales-macros';
const schema = String(Cypress.env('postgresTargetSchema'));
const report = 'model.sales_macros.package_report';
const parent = 'model.sales_macros.stg_orders';
const macro = '{% macro cents(x) %} ({{ x }} * 100) {% endmacro %}\n';
const relative = 'raven_metrics/macros/cents.sql';
const original = root + '/vendor/' + relative;
const approved = [
  {
    name: 'raven_metrics',
    version: '1.0.0',
    sha256: '88ef2ff3ab87f17103effeea788a3218b3893a141a591deb3399fc1b038fb001',
  },
];
const files = {
  [root + '/dbt_project.yml']: `name: sales_macros
version: '1.0.0'
config-version: 2
profile: dvt_live_proof
vars:
  measures: [amount, fee]
`,
  [root + '/packages.yml']: 'packages:\n  - local: vendor/raven_metrics\n',
  [root + '/vendor/raven_metrics/dbt_project.yml']:
    "name: raven_metrics\nversion: '1.0.0'\nconfig-version: 2\n",
  [original]: macro.replace('* 100', '* 10'),
  [root + '/models/sources.yml']: `version: 2
sources:
  - name: raw
    schema: raw
    tables:
      - name: orders
`,
  [root + '/models/stg_orders.sql']:
    "select order_id, amount, 2 as fee from {{ source('raw','orders') }}",
  [root + '/models/package_report.sql']: `{{ config(materialized='table') }}
select order_id
{% for field in var('measures') %}
 , cast({{ raven_metrics.cents(field) }} as bigint) as {{ field }}_cents
{% endfor %}
from {{ ref('stg_orders') }}`,
};

function install(expected: 'unapproved' | 'installed' | 'unchanged'): void {
  cy.get('[data-slot="dbt-project-packages-command"]').should('be.enabled').click();
  cy.wait('@packages', { responseTimeout: 120_000 }).then(({ request, response }) => {
    expect(request.body).to.deep.equal({
      schemaVersion: 'install-dbt-project-packages-command.v1',
      projectRoot: root,
    });
    if (expected === 'unapproved') {
      expect(response?.statusCode).to.equal(422);
      expect(response?.body.error.reason).to.equal('dbt_package_installation_unapproved');
      cy.contains('Ask the administrator').should('be.visible');
      return;
    }
    expect(response?.statusCode).to.equal(200);
    const receipt = DbtProjectPackagesReceiptSchema.parse(response?.body);
    expect(receipt.disposition).to.equal(expected);
    expect(receipt.packages).to.deep.equal(approved);
    cy.get('[data-slot="dbt-installed-packages"]')
      .should('contain.text', 'raven_metrics 1.0.0')
      .and('contain.text', receipt.lockSha256);
    readLiveWorkspaceFile(root + '/package-lock.yml')
      .its('body')
      .should('have.property', 'contentSha256', receipt.lockSha256);
    waitForLiveWorkspaceFileContent({
      path: root + '/dbt_packages/' + relative,
      expectedContent: macro,
    });
  });
  cy.get('[data-slot="dbt-project-import-command"]').should('be.disabled');
}

function checkRows(): void {
  verifyWarehouse(
    `select order_id,amount_cents,fee_cents from ${schema}.package_report order by order_id`,
    [
      ['1', '12550', '200'],
      ['2', '9800', '200'],
      ['3', '21275', '200'],
    ]
  );
}

function beforePublication(): void {
  verifyWarehouse(
    `select table_name from information_schema.tables where table_schema='${schema}' and table_name='package_report'`,
    []
  );
}

function build(checkPreview: () => void): void {
  submitDbtCommand({
    root,
    canvas,
    operation: { command: 'build', resourceId: report },
    dependencies: [parent],
    checkPreview,
  }).then((path) => {
    inspectCommandRun(path, [parent, report]);
    readCommandReceipt({
      step: report,
      command: 'build',
      check: (evidence) => {
        expect(evidence.observations.result?.status).to.equal('success');
        expect(evidence.observations.result?.rowsAffected).to.equal(3);
        expect(evidence.observations.result?.durationMs).to.be.greaterThan(0);
      },
    });
    checkRows();
  });
}

describe('approved local dbt packages in a file-backed project', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }
    expect(schema).to.match(/^[a-zA-Z0-9_]+$/u);
    return seedLiveWorkspaceFiles(files);
  });
  it('rejects changed bytes, installs, validates and reopens without another implicit install', () => {
    cy.intercept('POST', '**/workspace/dbt/import/packages*').as('packages');
    cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
    openDbtImport(root, canvas);
    install('unapproved');
    replaceLiveWorkspaceFile(original, macro);
    install('installed');
    install('unchanged');
    validateAndImport(root, canvas);
    build(beforePublication);
    build(checkRows);
    cy.get('@packages.all').should('have.length', 3);
    waitForLiveWorkspaceFileContent({ path: original, expectedContent: macro });
    const path = root + '/models/package_report.sql';
    waitForLiveWorkspaceFileContent({ path, expectedContent: files[path]! });
  });
});
