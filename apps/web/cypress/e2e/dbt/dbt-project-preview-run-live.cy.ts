/**
 * Owned concern: prove file-authoritative dbt Preview and Run through the real
 * browser, protected API, persisted plan, Temporal worker, and dbt CLI.
 * @baseline GH-3610: canonical source labels and actual graph readiness govern public gestures.
 * @decision Target the model title for inspection and retain exact file/plan/run evidence.
 * @consequence Expanded field rows and startup timing cannot substitute for admitted selection.
 * @version 1.0.1
 */
import { DbtProjectGraphProjectionSchema, type DbtProjectGraphProjection } from '@dvt/contracts';

import {
  clickButtonNatively,
  clickPreviewExecutionPlan,
  openCanvasNodeOperations,
  selectCanvasClosure,
} from '../../support/canvasExecutionSelection';
import {
  visitObservedDbtProject,
  waitForCompletedDbtRun,
  type ObservedRequest,
  type LiveRunEvents,
} from '../../support/dbtFileProjection/observedRun';
import {
  previewDbtOrders,
  previewOrderReference,
  showDbtCard,
} from '../../support/dbtFileProjection/orderPreview';
import {
  adoptLiveDbtProjectFileAuthority,
  requestLiveDbtProjectGraph,
  seedLiveWorkspaceFiles,
} from '../../support/dbtProjectLive';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveRunEvents,
  resolveLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';

const PROJECT_ROOT = 'analytics-run';
const CANVAS_ID = 'analytics-run-files';
const MODEL_UNIQUE_ID = 'model.analytics_run.orders';
const SUMMARY_MODEL_UNIQUE_ID = 'model.analytics_run.order_summary';
const SOURCE_UNIQUE_ID = 'source.analytics_run.raw.orders';

const SEED_ID = 'seed.analytics_run.customer_directory';
const PROJECT_FILES: Readonly<Record<string, string>> = {
  [`${PROJECT_ROOT}/seeds/customer_directory.csv`]:
    'customer_id,customer_name\n1,Ada\n2,Leo\n3,Sam\n',
  [`${PROJECT_ROOT}/dbt_project.yml`]: `
name: analytics_run
version: '0.1.0'
config-version: 2
profile: dvt_live_proof
model-paths: ['models']
clean-targets: ['target', 'dbt_packages']
`,
  [`${PROJECT_ROOT}/models/schema.yml`]: `
version: 2
sources:
  - name: raw
    schema: raw
    tables:
      - name: orders
        description: Governed live order intake
        columns:
          - name: order_id
            data_type: integer
          - name: customer
            data_type: text
          - name: amount
            data_type: numeric
models:
  - name: orders
    description: File-authoritative curated orders
    columns:
      - name: order_id
        data_type: integer
        tests:
          - not_null
          - unique
      - name: customer
        data_type: text
      - name: amount
        data_type: numeric
  - name: order_summary
    description: Downstream order totals used to prove dependency closure
`,
  [`${PROJECT_ROOT}/models/orders.sql`]: `
{{ config(materialized='view') }}

select order_id, customer, amount
from {{ source('raw', 'orders') }}
`,
  [`${PROJECT_ROOT}/models/order_summary.sql`]: `
{{ config(materialized='view') }}

select count(*) as order_count, sum(amount) as gross_amount
from {{ ref('orders') }}
`,
};

function expectSourceCannotExecute(): void {
  const model = `.react-flow__node[data-id="${MODEL_UNIQUE_ID}"]`;
  showDbtCard(MODEL_UNIQUE_ID);
  cy.get(`.react-flow__node[data-id="${SOURCE_UNIQUE_ID}"]`).should('not.exist');
  cy.get(model)
    .find('[data-slot="graph-node-compact-sources"]')
    .should('have.attr', 'aria-pressed', 'true')
    .click()
    .should('have.attr', 'aria-pressed', 'false');
  openCanvasNodeOperations(SOURCE_UNIQUE_ID);
  cy.get('[data-slot="canvas-node-context-menu"]')
    .should('not.contain.text', 'Select for execution')
    .and('not.contain.text', 'Select node');
  cy.get('body').type('{esc}');
}

function expectFreshProjectRevision(): Cypress.Chainable<DbtProjectGraphProjection> {
  return requestLiveDbtProjectGraph(PROJECT_ROOT, CANVAS_ID).then((response) => {
    expect(response.status).to.equal(200);
    const projection = DbtProjectGraphProjectionSchema.parse(response.body);
    expect(projection.freshness).to.equal('fresh');
    expect(projection.projectRevision.contentSetSha256).to.match(/^[a-f0-9]{64}$/);
    expect(projection.projectRevision.dbtVersion).to.be.a('string').and.not.to.equal('');
    expect(projection.analysisSha256).to.match(/^[a-f0-9]{64}$/);
    expect(projection.executionTarget).to.deep.include({
      provider: 'temporal',
      adapter: 'postgres',
      targetName: 'analysis',
      connectionRef: {
        schemaVersion: 'connection-ref.v1',
        connectionId: 'local-postgres-proof',
        provider: 'postgres',
      },
      resolutionSource: 'environment-default',
    });
    expect(projection.capabilities).to.deep.include({ canPreview: true, canRun: true });
    return projection;
  });
}

function inspectProjectExecutionTarget(): void {
  cy.get(`.react-flow__node[data-id="${MODEL_UNIQUE_ID}"]`)
    .should('be.visible')
    .and('contain.text', 'Orders');
  cy.get(
    `.react-flow__node[data-id="${MODEL_UNIQUE_ID}"] [data-slot="graph-node-card-title"]`
  ).click();
  cy.get('[data-slot="canvas-node-workbench-tab-general"]', { timeout: 20_000 })
    .should('be.visible')
    .click();
  cy.get('[data-slot="dbt-execution-target-binding"]')
    .should('be.visible')
    .and('contain.text', 'analysis')
    .and('contain.text', 'postgres / local-postgres-proof')
    .and('contain.text', 'Environment default')
    .and('not.contain.text', 'DBT_PROFILES_DIR');
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
  cy.get('[data-slot="canvas-node-workbench-overlay"]').should('not.exist');
}

function expectPreviewScope(): void {
  cy.get('[data-testid="plan-preview-modal"]', { timeout: 30_000 })
    .should('be.visible')
    .within(() => {
      cy.contains('Execution Preview').should('be.visible');
      cy.get('[aria-label="Canvas"]').should('have.text', CANVAS_ID);
      cy.get('[aria-label="Project root"]').should('have.text', PROJECT_ROOT);
      cy.get('[aria-label="Project revision"]')
        .invoke('text')
        .should('match', /[a-f0-9]{64}/);
      cy.get('[aria-label="Analysis revision"]')
        .invoke('text')
        .should('match', /[a-f0-9]{64}/);
      cy.get('[aria-label="Requested resources"]').should('have.text', SUMMARY_MODEL_UNIQUE_ID);
      cy.get('[aria-label="Included dependencies"]').should('have.text', MODEL_UNIQUE_ID);
      cy.get('[aria-label="Authorized execution scope"]')
        .should('contain.text', MODEL_UNIQUE_ID)
        .and('contain.text', SUMMARY_MODEL_UNIQUE_ID);
      cy.get('[aria-label="Executor"]').should('have.text', 'temporal');
      cy.get('[aria-label="Adapter"]').should('have.text', 'postgres');
      cy.get('[aria-label="Target"]').should('have.text', 'analysis');
      cy.get('[aria-label="Connection"]').should('have.text', 'postgres / local-postgres-proof');
      cy.get('[aria-label="Resolved by"]').should('have.text', 'Environment default');
      cy.root().should('not.contain.text', 'DBT_PROFILES_DIR');
    });
}

function expectCompletedProjectRun(expectedIds: string[]): void {
  cy.location('pathname', { timeout: 30_000 })
    .should('match', /^\/runs\/[^/]+$/)
    .then((pathname) => {
      const runId = pathname.split('/').pop();
      expect(runId).to.be.a('string').and.not.to.equal('');

      return waitForCompletedDbtRun(runId!).then((snapshot) => {
        expect(snapshot.status.toLowerCase()).to.equal('completed');
        expect(snapshot.provenance?.persistedPlan?.sourceRef).to.match(/^dvt-plan:\/\//);

        return readLiveRunEvents(runId!).then((eventsResponse) => {
          expect(eventsResponse.status).to.equal(200);
          const events = (eventsResponse.body as LiveRunEvents).items ?? [];
          const eventTypes = events.map(({ eventType }) => eventType);
          expect(eventTypes).to.include.members([
            'RunQueued',
            'RunStarted',
            'StepCompleted',
            'RunCompleted',
          ]);
          const completedSteps = events.filter(({ eventType }) => eventType === 'StepCompleted');
          expect(completedSteps.map(({ stepId }) => stepId)).to.have.members(expectedIds);
        });
      });
    });
}

describe('dbt project file Preview and Run live vertical', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }

    return seedLiveWorkspaceFiles(PROJECT_FILES).then(() =>
      adoptLiveDbtProjectFileAuthority(PROJECT_ROOT, CANVAS_ID)
    );
  });

  beforeEach(() => {
    resetE2eApiStubs();
  });

  it('reads the file model from a reference saved on a native Canvas', () => {
    expectFreshProjectRevision().then((projection) =>
      previewOrderReference(projection, MODEL_UNIQUE_ID)
    );
  });

  it('previews and refreshes current rows from the model card while rejecting a stale revision', () => {
    const requests: ObservedRequest[] = [];
    visitObservedDbtProject(PROJECT_ROOT, CANVAS_ID, requests);
    previewDbtOrders(CANVAS_ID, MODEL_UNIQUE_ID, requests);
  });

  it('runs the selected model from the exact analyzed project revision without regeneration', () => {
    const observedRequests: ObservedRequest[] = [];

    expectFreshProjectRevision();

    visitObservedDbtProject(PROJECT_ROOT, CANVAS_ID, observedRequests);

    expectSourceCannotExecute();
    inspectProjectExecutionTarget();
    cy.get(`.react-flow__node[data-id="${SUMMARY_MODEL_UNIQUE_ID}"]`)
      .should('be.visible')
      .and('contain.text', 'Order Summary');
    selectCanvasClosure([SUMMARY_MODEL_UNIQUE_ID]);

    clickPreviewExecutionPlan();

    cy.wrap(null, { timeout: 60_000 }).should(() => {
      const previewRequest = observedRequests.find(
        ({ method, url }) => method === 'POST' && url.includes('/plans/preview')
      );
      expect(previewRequest, JSON.stringify(previewRequest)).to.include({ status: 200 });
    });

    expectPreviewScope();
    cy.wrap(null).should(() => {
      expect(
        observedRequests.some(
          ({ method, url }) => method === 'POST' && url.includes('/plans/preview')
        )
      ).to.equal(true);
      expect(
        observedRequests.some(
          ({ method, url }) => method !== 'GET' && url.includes('/workspace/files/')
        )
      ).to.equal(false);
      expect(observedRequests.some(({ url }) => url.includes('/workspace/graph/draft'))).to.equal(
        false
      );
    });

    clickButtonNatively('Start Run');

    expectCompletedProjectRun([MODEL_UNIQUE_ID, SUMMARY_MODEL_UNIQUE_ID]);

    cy.reload();
    cy.contains('Runtime snapshot', { timeout: 30_000 }).should('be.visible');
    cy.get('body').should('not.contain.text', 'DBT_PROFILES_DIR');
  });

  it('loads one explicitly selected CSV and reads the resulting PostgreSQL rows', () => {
    visitObservedDbtProject(PROJECT_ROOT, CANVAS_ID, []);
    cy.get(`.react-flow__node[data-id="${SEED_ID}"]`, { timeout: 60000 }).should('exist');
    cy.get('.react-flow__controls-fitview').click();
    cy.get(`.react-flow__node[data-id="${SEED_ID}"]`).should('be.visible');
    selectCanvasClosure([SEED_ID]);
    clickPreviewExecutionPlan();
    cy.get('[data-testid="plan-preview-modal"]', { timeout: 60000 })
      .should('be.visible')
      .within(() => {
        cy.get('[aria-label="Requested resources"]').should('have.text', SEED_ID);
        cy.get('[aria-label="Project revision"]')
          .invoke('text')
          .should('match', /[a-f0-9]{64}/);
        cy.get('[aria-label="Connection"]').should('have.text', 'postgres / local-postgres-proof');
      });
    clickButtonNatively('Start Run');
    expectCompletedProjectRun([SEED_ID]);
    const query = new URLSearchParams(resolveLiveWorkspaceSession());
    cy.request({
      method: 'POST',
      url: `${Cypress.env('apiBaseUrl')}/workspace/sql/executions?${query}`,
      auth: { bearer: String(Cypress.env('apiBearerToken')) },
      log: false,
      body: {
        connectionId: 'local-postgres-proof',
        sql: `select customer_id,customer_name from "${Cypress.env('postgresTargetSchema')}".customer_directory order by customer_id`,
        limit: 4,
      },
    }).then((response) => {
      expect(response.body.result?.rows).to.deep.equal([
        { values: ['1', 'Ada'] },
        { values: ['2', 'Leo'] },
        { values: ['3', 'Sam'] },
      ]);
    });
  });

  it('does not present a DBT source as an executable selection root', () => {
    const observedRequests: ObservedRequest[] = [];
    visitObservedDbtProject(PROJECT_ROOT, CANVAS_ID, observedRequests);

    expectSourceCannotExecute();
    openCanvasNodeOperations(MODEL_UNIQUE_ID);
    cy.contains(
      '[data-slot="canvas-node-context-menu-item"]',
      /^(Select for execution|Select node)$/
    ).should('be.visible');
    cy.get('body').type('{esc}');

    cy.wrap(null).should(() => {
      expect(
        observedRequests.some(
          ({ method, url }) => method === 'POST' && url.includes('/plans/preview')
        )
      ).to.equal(false);
    });
  });
});
