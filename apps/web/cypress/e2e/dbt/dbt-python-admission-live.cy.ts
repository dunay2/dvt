/** Validate a project, synchronize a Python model externally, and prove SQL independence on PostgreSQL. */
import {
  inspectCommandRun,
  readCommandReceipt,
  submitDbtCommand,
} from '../../support/dbtFileProjection/commandRun';
import {
  openDbtCodeFile,
  visitObservedDbtProject,
} from '../../support/dbtFileProjection/observedRun';
import { openDbtImport, validateAndImport } from '../../support/dbtFileProjection/projectImport';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import { saveLiveWorkspaceFile, seedLiveWorkspaceFiles } from '../../support/dbtProjectLive';
import { hasLiveProtectedRuntimeEnv, readLiveRunIds } from '../../support/liveProtectedRuntime';

const root = 'python_compatibility';
const canvas = 'python-compatibility';
const schema = String(Cypress.env('postgresTargetSchema'));
const reportFile = root + '/models/qa_sql_report.sql';
const base = 'model.python_compatibility.qa_sql_base';
const python = 'model.python_compatibility.qa_python';
const report = 'model.python_compatibility.qa_sql_report';
const reason = /PostgreSQL.*Python.*model\.python_compatibility\.qa_python.*SQL/u;

function adoptSqlAndSyncExternalRevision(): void {
  openDbtImport(root, canvas);
  validateAndImport(root, canvas);
  cy.task('syncDbtPythonModel');
  saveLiveWorkspaceFile(reportFile, "select * from {{ ref('qa_python') }}");
}

function rejectNewImport(): void {
  openDbtImport(root, 'second-import');
  cy.get('[data-slot="dbt-project-validate-command"]').should('be.enabled').click();
  cy.get('[data-slot="dbt-project-import-dialog"]', { timeout: 60000 })
    .should('contain.text', 'qa_python.py')
    .and('contain.text', 'Python files')
    .and('contain.text', 'Convert the model to SQL')
    .and('contain.text', 'Rejected');
  cy.get('[data-slot="dbt-project-import-command"]').should('be.disabled');
}

function checkFlow(): void {
  visitObservedDbtProject(root, canvas, []);
  cy.get('[data-slot="dbt-file-command"]', { timeout: 90000 }).should('be.visible').select('build');
  for (const id of [python, report]) {
    cy.get('[data-slot="dbt-file-target"]').should('be.enabled').select(id);
    cy.get('[data-slot="shell-preview-command"]').should('be.disabled');
    cy.get('[data-slot="shell-run-command"]').should('be.disabled');
    cy.contains(reason).should('be.visible');
  }
}

function checkCode(): void {
  openDbtCodeFile(root, canvas, reportFile);
  cy.contains('[data-slot="code-model-commands"] [role="status"]', reason, {
    timeout: 90000,
  }).should('be.visible');
  cy.get('[data-slot="code-compile-model"]').should('be.disabled');
  cy.get('[data-slot="code-execute-model"]').should('be.disabled');
}

function checkSql(): void {
  submitDbtCommand({ root, canvas, operation: { command: 'build', resourceId: base } }).then(
    (path) => {
      inspectCommandRun(path, [base]);
      readCommandReceipt({
        step: base,
        command: 'build',
        check: (receipt) => {
          expect(receipt.observations.result?.status).to.equal('success');
        },
      });
      verifyWarehouse('select answer from ' + schema + '.qa_sql_base', [['42']]);
      verifyWarehouse(
        "select table_name from information_schema.tables where table_schema='" +
          schema +
          "' and table_name in ('qa_python','qa_sql_report')",
        []
      );
    }
  );
}

describe('Python admission on a real PostgreSQL dbt project', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }
    expect(schema).to.match(/^dvt_live_selected_closure_[0-9]+_[0-9]+$/u);
    return seedLiveWorkspaceFiles({
      [root + '/dbt_project.yml']:
        "name: python_compatibility\nversion: '1.0.0'\nconfig-version: 2\nprofile: dvt_live_proof\n",
      [root + '/models/qa_sql_base.sql']: 'select 42 as answer',
    });
  });
  it('explains blocked imports and dependencies but still publishes the healthy SQL parent', () => {
    cy.intercept('POST', '**/plans/preview*').as('preview');
    cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
    readLiveRunIds().as('initialRuns');
    adoptSqlAndSyncExternalRevision();
    rejectNewImport();
    checkCode();
    checkFlow();
    cy.get('@preview.all').should('have.length', 0);
    cy.get('@initialRuns').then((initial) => readLiveRunIds().should('deep.equal', initial));
    checkSql();
    cy.get('@preview.all').should('have.length', 1);
  });
});
