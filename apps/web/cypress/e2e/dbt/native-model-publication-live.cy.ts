/** Publish a native JOIN, inspect the unchanged draft, then build a byte-for-byte copy in a separate dbt project. */
import {
  nativeDbtArtifactPaths,
  TransformSqlProjectionResponseSchema,
  TransformDataSampleResponseSchema,
  parseGraphDbtModelDivergenceMarker,
  canvasPostgresPlanSubject,
} from '@dvt/contracts';

import {
  inspectCommandRun,
  readCommandReceipt,
  submitDbtCommand,
} from '../../support/dbtFileProjection/commandRun';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import {
  adoptLiveDbtProjectFileAuthority,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveGraphDraft,
  readLiveWorkspaceFile,
  resolveLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import { type PublicationWorkspace, liveTargetSchema } from '../../support/postgresPublicationFlow';
import { createPublicationInputs } from '../../support/postgresPublicationInputs';
import {
  openWorkbenchModel,
  openWorkbenchProperties,
  previewWorkbenchModel,
} from '../../support/relationalWorkbench/navigation';
import { authorJoin, columns, rows, sources } from '../../support/typedPostgresJoin';

const name = 'native_typed_join';
const sourcePath = 'models/sources/src_pcv1.yml';
const paths = nativeDbtArtifactPaths(name);
const projectFiles = [...Object.values(paths), sourcePath];
const root = 'native_project';
const canvas = 'read-native-copy';
const step = 'model.analytics.' + name;

function inspectNativeJoin({ modelId }: PublicationWorkspace): void {
  openWorkbenchModel(modelId);
  cy.intercept('GET', '**/transforms/' + modelId + '/data-sample?*').as('sample');
  previewWorkbenchModel(modelId);
  cy.wait('@sample', { timeout: 30000 }).then(({ response }) => {
    const sample = TransformDataSampleResponseSchema.parse(response?.body);
    expect(sample.columns.map((column) => column.name)).to.deep.equal(columns);
    expect(sample.rows.map((row) => row.values)).to.have.deep.members(rows);
    expect(sample.truncated).to.equal(false);
  });
  cy.intercept('GET', '**/transforms/' + modelId + '/sql?*').as('sql');
  openWorkbenchProperties(modelId);
  cy.get('[data-slot="canvas-node-workbench-tab-code"]').click();
}

function confirmArtifactWrite(workspace: PublicationWorkspace): void {
  readLiveWorkspaceFile(sourcePath, workspace.scope)
    .its('body.content')
    .as('originalYaml', { type: 'static' });
  cy.intercept('POST', '**/workspace/dbt/graph-artifacts/publications?*').as('publish');
  cy.wait('@sql').then(({ response }) => {
    const result = TransformSqlProjectionResponseSchema.parse(response?.body);
    const { readableSqlSha256: readable, ...identity } = canvasPostgresPlanSubject(result);
    expect(result.transformNodeId).to.equal(workspace.modelId);
    expect(result.sql).to.match(/\bJOIN\b/iu);
    if (readable) expect(result.presentation?.status).to.equal('rewritten');
    cy.contains('button', 'Publish to dbt').should('be.visible').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('input').clear().type(name);
      for (const path of Object.values(paths)) cy.contains('li', path).should('be.visible');
      cy.contains('button', /^Publish$/u).click();
      cy.contains('Files saved in the project.', { timeout: 30000 }).should('be.visible');
    });
    cy.wait('@publish').then(({ request, response: receipt }) => {
      expect(request.body).to.deep.equal({ nativeModel: { ...identity, name } });
      expect(receipt?.statusCode).to.equal(200);
      expect(receipt?.body.kind).to.equal('applied');
      expect(receipt?.body.writes.map((write: { path: string }) => write.path)).to.have.members(
        Object.values(paths)
      );
    });
    cy.contains('[role="dialog"] button', /^Close$/u).click();
    cy.reload();
    cy.get('#app-loading-screen', { timeout: 30000 }).should('not.exist');
    readLiveGraphDraft(workspace.scope).then(({ body }) => {
      expect((body as { record: { revision: string } }).record.revision).to.equal(
        result.draftRevision
      );
    });
  });
}

function copyPublishedFiles({ scope }: PublicationWorkspace): void {
  expect(scope.projectId).not.to.equal(resolveLiveWorkspaceSession().projectId);
  const files: Record<string, string> = {};
  for (const path of projectFiles) {
    readLiveWorkspaceFile(path, scope).then(({ body }) => {
      const content = (body as { content: string }).content;
      if (path === sourcePath) cy.get('@originalYaml').should('equal', content);
      if (path === paths.schema) expect(content).not.to.contain('sources:');
      if (path === paths.model) {
        expect(parseGraphDbtModelDivergenceMarker(content)?.valid).to.equal(true);
        expect(content.match(/\{\{ source\(/gu)).to.have.length(2);
      }
      files[root + '/' + path] = content;
    });
  }
  const query = new URLSearchParams({ ...scope, path: paths.configuration });
  cy.request({
    method: 'GET',
    url: `${Cypress.env('apiBaseUrl')}/workspace/dbt-project-git/status?${query}`,
    auth: { bearer: String(Cypress.env('apiBearerToken')) },
    log: false,
  }).then(({ body }) => {
    expect(body.changes.map((change: { path: string }) => change.path)).to.have.members(
      projectFiles
    );
    return seedLiveWorkspaceFiles(files);
  });
}

function checkIndependentBuild(): void {
  adoptLiveDbtProjectFileAuthority(root, canvas);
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
  verifyWarehouse(
    `select * from ${liveTargetSchema()}.${name} order by customer_id, sale_day nulls first`,
    rows
  );
}

describe('Saved Canvas model as a dbt project', () => {
  beforeEach(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
    resetE2eApiStubs();
  });
  it('preserves imported source aliases, signed keys, decimal, timestamps, duplicates and nulls in a real dbt build', () => {
    createPublicationInputs('Publish native', sources).then((workspace) => {
      authorJoin(workspace);
      inspectNativeJoin(workspace);
      confirmArtifactWrite(workspace);
      copyPublishedFiles(workspace);
      checkIndependentBuild();
    });
  });
});
