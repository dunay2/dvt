/** Review saved dbt sources in Projects, reject a stale commit and execute the reviewed macro with native dbt. */
import {
  inspectCommandRun,
  readCommandReceipt,
  submitDbtCommand,
} from '../../support/dbtFileProjection/commandRun';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import {
  adoptLiveDbtProjectFileAuthority,
  replaceLiveWorkspaceFile,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import {
  hasLiveProtectedRuntimeEnv,
  resolveLiveWorkspaceSession,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';

const root = 'git_project';
const canvas = 'git-project-review';
const table = 'qa_git_clients';
const step = `model.${root}.${table}`;
const config = root + '/dbt_project.yml';
const macro = root + '/macros/region.sql';
const model = root + '/models/' + table + '.sql';
const schema = String(Cypress.env('postgresTargetSchema'));
const panel = '[data-slot="dbt-project-git"]';
const changes = /^(Review Git changes|Revisar cambios en Git)$/u;
const commitLabel = /^(Commit project|Hacer commit del proyecto)$/u;
const message = 'Review shipping regions';
const updated = '{% macro region(value) %} upper({{ value }}) {% endmacro %}\n';
const files = {
  [config]: `name: ${root}
version: '1.0.0'
config-version: 2
profile: dvt_live_proof
`,
  [root + '/models/sources.yml']: `version: 2
sources:
  - name: raw
    schema: raw
    tables:
      - name: client
`,
  [macro]: '{% macro region(value) %} lower({{ value }}) {% endmacro %}\n',
  [model]: `{{ config(materialized='table') }}
select client_id::text as id, {{ region('country') }} as region
from {{ source('raw','client') }}
`,
};

function openProject(): void {
  const { tenantId, projectId } = resolveLiveWorkspaceSession();
  const search = new URLSearchParams({
    tenant: tenantId,
    project: projectId,
    section: 'repository',
  });
  visitWithLiveWorkspaceSession('/projects?' + search);
  cy.get('option[value="' + config + '"]', { timeout: 30000 })
    .parent('select')
    .select(config);
  cy.get(panel).should('contain.text', config);
}
function reviewProject(): void {
  cy.get(panel).contains('button', changes).click();
  cy.wait('@status').its('response.statusCode').should('equal', 200);
  cy.get(panel).should('contain.text', 'main').find('li').should('have.length', 4);
  cy.get(panel).contains('code', 'macros/region.sql').should('be.visible');
}

function commitReviewedProject(): void {
  openProject();
  reviewProject();
  cy.get(panel).find('input').type(message);
  replaceLiveWorkspaceFile(macro, updated);
  cy.get(panel).contains('button', commitLabel).click();
  cy.wait('@commit').its('response.statusCode').should('equal', 409);
  cy.get(panel)
    .find('[role="alert"]')
    .contains(/Review the changes again|Vuelve a revisar los cambios/u)
    .should('be.visible');
  cy.get(panel).contains('button', commitLabel).should('be.disabled');
  reviewProject();
  cy.get(panel).find('input').should('have.value', message);
  cy.get(panel).contains('button', commitLabel).click();
  cy.wait('@commit').then(({ request, response }) => {
    expect(request.body.dbtProject).to.deep.equal({ expectedHead: null });
    expect(response?.statusCode).to.equal(200);
    expect(response?.body.commitSha).to.match(/^[a-f0-9]{40,64}$/u);
    cy.get(panel).should('contain.text', response?.body.commitSha.slice(0, 12));
  });
  cy.get(panel)
    .contains(/No saved changes to commit|No hay cambios guardados pendientes de commit/u)
    .should('be.visible');
  cy.get('@commit.all').should('have.length', 2);
}

function reopenMacro(): void {
  openProject();
  cy.get('option[value="' + macro + '"]')
    .parent('select')
    .select(macro);
  cy.get('[data-slot="code-file-version-history"]').contains('button', message).click();
  cy.wait('@version').then(({ request, response }) => {
    expect(new URL(request.url).searchParams.get('dbtProjectRoot')).to.equal(root);
    expect(response?.body.path).to.equal(macro);
    expect(response?.body.content).to.equal(updated);
  });
}

function buildProject(): void {
  cy.intercept('POST', '**/plans/preview*').as('preview');
  cy.intercept('GET', '**/events/*/dbt-evidence*').as('stepEvidence');
  submitDbtCommand({ root, canvas, operation: { command: 'build', resourceId: step } }).then(
    (path) => {
      inspectCommandRun(path, [step]);
      readCommandReceipt({
        step,
        command: 'build',
        check: (receipt) => {
          expect(receipt.observations.result?.status).to.equal('success');
        },
      });
    }
  );
  verifyWarehouse(`select id,region from ${schema}.${table} order by id`, [
    ['C-001', 'ES'],
    ['C-014', 'US'],
  ]);
}

describe('Scoped dbt project Git in Projects', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }
    expect(schema).to.match(/^dvt_live_selected_closure_[0-9]+_[0-9]+$/u);
    return seedLiveWorkspaceFiles(files);
  });

  it('reviews a real tree, detects drift, reopens Git history and builds the confirmed project', () => {
    cy.viewport(1366, 800);
    cy.intercept('GET', '**/workspace/dbt-project-git/status*').as('status');
    cy.intercept('POST', '**/workspace/file-history/*').as('commit');
    cy.intercept('GET', /\/workspace\/file-history\/[^/]+\/[a-f0-9]{40,64}\?/u).as('version');
    commitReviewedProject();
    reopenMacro();
    adoptLiveDbtProjectFileAuthority(root, canvas);
    buildProject();
  });
});
