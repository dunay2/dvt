/** Validate the active profile and exact file revision of the seventeen generated course files. */
import {
  DBT_PROJECT_GRAPH_PROJECTION_FEATURE,
  DbtProjectGraphProjectionSchema,
  type DbtProjectGraphProjection,
} from '@dvt/contracts';

import { getVisibleCanvasNode } from '../../support/canvasExecutionSelection';
import { openDbtCodeFile } from '../../support/dbtFileProjection/observedRun';
import { openDbtImport, validateAndImport } from '../../support/dbtFileProjection/projectImport';
import {
  createSalesFiles,
  expectOriginalFiles,
  salesFiles,
  salesProfile,
} from '../../support/dbtFileProjection/salesTemplates';
import { replaceLiveWorkspaceFile } from '../../support/dbtProjectLive';
import { hasLiveProtectedRuntimeEnv, readLiveRunIds } from '../../support/liveProtectedRuntime';

const root = 'sales_course';
const canvas = 'sales-course';
const stage = 'model.raven_sales.stg_orders';
const config = root + '/' + salesFiles.project;

function rejectUnavailableProfile(original: string): void {
  replaceLiveWorkspaceFile(config, original.replace(salesProfile, 'profile_not_available'));
  openDbtImport(root, canvas);
  cy.get('[data-slot="dbt-project-validate-command"]').should('be.enabled').click();
  cy.get('[data-slot="dbt-project-import-dialog"]', { timeout: 120_000 })
    .should('contain.text', 'Validation rejected')
    .and('not.contain.text', 'postgres://')
    .and('not.contain.text', 'password');
  cy.get('[data-slot="dbt-project-import-command"]').should('be.disabled');
  replaceLiveWorkspaceFile(config, original);
}

function inspectTarget(): void {
  cy.get('.react-flow__node[data-id="' + stage + '"]', { timeout: 90_000 }).should('exist');
  cy.get('.react-flow__controls-fitview').click();
  getVisibleCanvasNode(stage).find('[data-slot="graph-node-card-title"]').click();
  cy.get('[data-slot="canvas-node-workbench-tab-general"]').should('be.visible').click();
  cy.get('[data-slot="dbt-execution-target-binding"]')
    .should('be.visible')
    .and('contain.text', 'analysis')
    .and('contain.text', 'postgres / local-postgres-proof')
    .and('not.contain.text', 'DBT_PROFILES_DIR');
}

type Revision = DbtProjectGraphProjection['projectRevision']['contentSetSha256'];
type Observation = 'imported' | 'reopened';
function observeProjection(alias: Observation): void {
  cy.intercept({
    method: 'GET',
    pathname: '/workspace/dbt/graph',
    query: {
      projectRoot: root,
      canvasId: canvas,
      projectionFeature: DBT_PROJECT_GRAPH_PROJECTION_FEATURE.analysisFiles,
    },
  }).as(alias);
}
function inspectResources(graph: DbtProjectGraphProjection): void {
  const nodes = new Map(graph.nodes.map((resource) => [resource.uniqueId, resource]));
  const orders = nodes.get(stage);
  expect(orders?.description).to.contain('Each row represents one order');
  expect(orders?.columns.map((col) => col.description)).to.include('Stable order identifier');
  expect(orders?.materialized).to.equal('view');
  expect(nodes.get('model.raven_sales.customer_sales')?.materialized).to.equal('table');
  expect(nodes.get('model.raven_sales.order_values')?.materialized).to.equal('ephemeral');
  expect(nodes.get('model.raven_sales.orders_incremental')?.materialized).to.equal('incremental');
  expect(nodes.get('source.raven_sales.landing.orders')?.identifier).to.equal('sales_orders');
}

function inspectLineage(alias: Observation): Cypress.Chainable<Revision> {
  return cy
    .wait(`@${alias}` as const, { requestTimeout: 90_000, responseTimeout: 120_000 })
    .then(({ response }) => {
      expect(response?.statusCode).to.equal(200);
      const graph = DbtProjectGraphProjectionSchema.parse(response?.body);
      expect(graph.freshness).to.equal('fresh');
      expect(graph.projectRevision.projectName).to.equal('raven_sales');
      expect(graph.capabilities).to.deep.include({ canPreview: true, canRun: true });
      inspectResources(graph);
      const links = graph.edges.map((link) => [link.sourceUniqueId, link.targetUniqueId]);
      expect(links).to.deep.include.members([
        ['source.raven_sales.landing.orders', stage],
        [stage, 'model.raven_sales.order_values'],
        ['model.raven_sales.order_values', 'model.raven_sales.customer_sales'],
        [stage, 'snapshot.raven_sales.orders_history'],
      ]);
      return graph.projectRevision.contentSetSha256;
    });
}

describe('Sales project from the Raven template catalog', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
  });
  it('rejects an unavailable profile and restores the generated project without changing its files', () => {
    readLiveRunIds().as('initialRuns', { type: 'static' });
    const files = createSalesFiles(root, Object.values(salesFiles));
    cy.then(() => {
      expect(files.size).to.equal(17);
      rejectUnavailableProfile(files.get(salesFiles.project)!);
    });
    openDbtImport(root, canvas);
    observeProjection('imported');
    validateAndImport(root, canvas);
    // The import offers enrichment of declared sources. This project loads its own CSV.
    cy.contains('[role="dialog"]', 'Add source', { timeout: 90_000 })
      .should('be.visible')
      .within(() => {
        cy.contains('button', 'Cancel').click();
      });
    cy.contains('[role="dialog"]', 'Add source').should('not.exist');
    inspectTarget();
    inspectLineage('imported').as('revision', { type: 'static' });
    observeProjection('reopened');
    openDbtCodeFile(root, canvas, config);
    cy.get('[data-slot="workspace-file-code-editor"][data-file-path="' + config + '"]', {
      timeout: 60_000,
    })
      .should('be.visible')
      .find('.view-lines')
      .should('contain.text', salesProfile);
    cy.contains('[role="dialog"]', 'Add source').should('not.exist');
    expectOriginalFiles(root, files);
    cy.get<Revision>('@revision').then((value) =>
      inspectLineage('reopened').should('equal', value)
    );
    cy.get('@initialRuns').then((initial) => readLiveRunIds().should('deep.equal', initial));
  });
});
