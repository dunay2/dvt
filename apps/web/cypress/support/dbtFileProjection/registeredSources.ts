/** Trace an imported PostgreSQL definition through LIVE preview and dbt file import. */
import {
  DBT_PROJECT_GRAPH_PROJECTION_FEATURE,
  DbtProjectGraphProjectionSchema,
  SourceDataSampleResponseSchema,
  type DbtProjectGraphProjection,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';

import { getVisibleCanvasNode } from '../canvasExecutionSelection';
import { createLiveProjectThroughUi } from '../liveProjectAuthoring';
import { buildAuthorizationHeaders, buildBearerAuth } from '../liveProtectedRequest';
import { readLiveGraphDraft, readLiveWorkspaceFile } from '../liveProtectedRuntime';
import {
  expectedLivePostgresSourceName,
  livePostgresDatabaseName,
} from '../liveWarehouseSourceImport';
import { hoverWorkbenchCard } from '../relationalWorkbench/pointer';

import { openDbtImport, validateAndImport } from './projectImport';
import { createSalesFiles, salesFiles } from './salesTemplates';

type Revision = DbtProjectGraphProjection['projectRevision']['contentSetSha256'];
const yamlPath = 'models/sources/src_public.yml';
const filesCanvas = 'registered-sources';
const root = '.';

export function otherProject(): Cypress.Chainable<WorkspaceGraphDraftScope> {
  return createLiveProjectThroughUi(`Source isolation ${Date.now()}`);
}

function checkIsolation(
  scope: WorkspaceGraphDraftScope,
  url: URL,
  other: WorkspaceGraphDraftScope
): void {
  expect(other.projectId).not.to.equal(scope.projectId);
  for (const [key, value] of Object.entries(scope))
    expect(url.searchParams.get(key), key).to.equal(value);
  for (const [key, value] of Object.entries(other)) url.searchParams.set(key, value);
  cy.request({
    method: 'GET',
    url: url.href,
    headers: buildAuthorizationHeaders(),
    auth: buildBearerAuth(),
    failOnStatusCode: false,
  }).then(({ status, body }) => {
    expect(status, 'no cross-project sample').to.be.oneOf([403, 404]);
    expect(body).not.to.have.property('rows');
  });
  readLiveGraphDraft(other, { failOnStatusCode: false }).its('status').should('equal', 404);
  readLiveWorkspaceFile(yamlPath, other, { failOnStatusCode: false })
    .its('status')
    .should('equal', 404);
}

export function previewRegisteredSource(
  scope: WorkspaceGraphDraftScope,
  id: string,
  other: WorkspaceGraphDraftScope
): void {
  cy.intercept('GET', '**/source-data-sample?*').as('registeredSample');
  cy.get('[data-testid="canvas-viewport"] .react-flow__controls-fitview').click();
  hoverWorkbenchCard('.react-flow__node[data-id="' + id + '"] [data-slot="canvas-node-shell"]');
  getVisibleCanvasNode(id).find('[data-slot="canvas-node-execute"]').focus().click();
  cy.wait('@registeredSample', { timeout: 30000 }).then(({ request, response }) => {
    expect(response?.statusCode).to.equal(200);
    const sample = SourceDataSampleResponseSchema.parse(response?.body);
    expect(sample.objectId).to.equal('relation/' + livePostgresDatabaseName() + '/public/source_1');
    expect(sample.provenance).to.include({ mode: 'live', navigation: 'bounded-first-page' });
    expect(sample.truncated).to.equal(false);
    expect(sample.rows.map((row) => row.values)).to.have.deep.members([
      ['1', 'Ada', '125.50'],
      ['2', 'Grace', '98.00'],
      ['3', 'Linus', '212.75'],
    ]);
    checkIsolation(scope, new URL(request.url), other);
  });
  cy.get('[data-slot="live-preview-facts"]')
    .should('contain.text', 'LIVE')
    .and('contain.text', 'PostgreSQL');
}

function observeGraph(): void {
  cy.intercept({
    method: 'GET',
    pathname: '/workspace/dbt/graph',
    query: {
      projectRoot: root,
      canvasId: filesCanvas,
      projectionFeature: DBT_PROJECT_GRAPH_PROJECTION_FEATURE.analysisFiles,
    },
  }).as('sourceManifest');
}

function checkFileSources(): Cypress.Chainable<Revision> {
  return cy
    .wait('@sourceManifest', { requestTimeout: 90000, responseTimeout: 120000 })
    .then(({ response }) => {
      expect(response?.statusCode).to.equal(200);
      const graph = DbtProjectGraphProjectionSchema.parse(response?.body);
      expect(graph.freshness).to.equal('fresh');
      const sources = graph.nodes.filter((node) => node.resourceType === 'source');
      expect(sources).to.have.length(2);
      for (const name of ['', 'after-placement'].map(expectedLivePostgresSourceName)) {
        const id = 'source.raven_sales.' + name + '.source_1';
        const source = sources.find((item) => item.uniqueId === id);
        expect(source, id).to.include({ name: 'source_1' });
        expect(source?.sourceLocation).to.include({ schema: 'public' });
        expect(source?.identifier ?? source?.name).to.equal('source_1');
      }
      return graph.projectRevision.contentSetSha256;
    });
}

export function inspectRegisteredSourceFiles(
  scope: WorkspaceGraphDraftScope,
  content: string,
  other: WorkspaceGraphDraftScope
): void {
  Cypress.env('workspaceTenantId', scope.tenantId);
  Cypress.env('workspaceProjectId', scope.projectId);
  Cypress.env('workspaceEnvironmentId', scope.environmentId);
  readLiveGraphDraft(scope).its('body.record').as('graphBeforeFiles', { type: 'static' });
  createSalesFiles(root, [salesFiles.project]);
  openDbtImport(root, filesCanvas);
  observeGraph();
  validateAndImport(root, filesCanvas);
  checkFileSources().as('registeredRevision', { type: 'static' });
  cy.contains('[role="dialog"]', 'Add source', { timeout: 90000 })
    .should('be.visible')
    .within(() => {
      cy.contains('button', 'Cancel').click();
    });
  cy.contains('[role="dialog"]', 'Add source').should('not.exist');
  cy.reload();
  cy.get<Revision>('@registeredRevision').then((revision) => {
    checkFileSources().should('equal', revision);
  });
  readLiveWorkspaceFile(yamlPath, scope).its('body').should('have.property', 'content', content);
  cy.get('@graphBeforeFiles').then((record) => {
    readLiveGraphDraft(scope).its('body.record').should('deep.equal', record);
  });
  readLiveWorkspaceFile(yamlPath, other, { failOnStatusCode: false })
    .its('status')
    .should('equal', 404);
}
