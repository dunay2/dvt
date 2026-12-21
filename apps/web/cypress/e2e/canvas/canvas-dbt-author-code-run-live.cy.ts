/**
 * Owned concern: prove the dbt authoring, generated Code, and Start Run path
 * against the live protected runtime without API stubs.
 * @baseline GH-3578: Model double-click opens its semantic editor, not Properties.
 * @decision Reuse the shared Properties gesture and observe menu dismissal.
 * @consequence General and Code share one settled inspector entry without changing evidence.
 * @version 1.0.0
 */
import { canvasViewCopy } from '../../../src/app/views/canvas/copy';
import { resolveCodeViewCopy } from '../../../src/app/views/code/codeViewCopy';
import {
  clickButtonNatively,
  clickPreviewExecutionPlan,
} from '../../support/canvasExecutionSelection';
import { replaceLiveWorkspaceFile } from '../../support/dbtProjectLive';
import { seedLiveSelectedClosureDraft } from '../../support/liveCanvasDraftAuthoring';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveGraphDraft,
  readLiveRunEvents,
  readLiveRunSnapshot,
  readLiveWorkspaceFile,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import { openWorkbenchProperties } from '../../support/relationalWorkbench/navigation';

const GENERATED_ORDER_ID_PROJECTION = 'origin."order_id" as "order_id"';
const GENERATED_AMOUNT_PROJECTION = 'origin."amount" as "amount"';
const EXTERNAL_MODEL_SQL = 'select externally_edited_amount from protected_project_code\n';

function openNodeWorkbench(nodeId: string): void {
  openWorkbenchProperties(nodeId);
  cy.get('[data-slot="canvas-node-workbench-tab-general"]').should('be.visible').click();
}

function openNodeCodeWorkbench(nodeId: string): void {
  openNodeWorkbench(nodeId);
  cy.get('[data-slot="canvas-node-workbench-tab-code"]').should('be.visible').click();
  cy.get('[data-testid="monaco-code-viewer"]', { timeout: 30_000 }).should('be.visible');
  cy.get('[data-testid="monaco-code-editor"]').should('not.exist');
}

function replaceInput(name: string, value: string): void {
  cy.get(`input[name="${name}"]`).should('be.enabled').clear().type(value);
}

function closeNodeWorkbench(): void {
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
  cy.get('[data-slot="canvas-node-workbench-overlay"]').should('not.exist');
}

function expectGeneratedModelSql(): void {
  cy.get('[data-testid="monaco-code-viewer"]')
    .find('.view-lines')
    .invoke('text')
    .should((renderedCode) => {
      const normalizedCode = renderedCode.replaceAll('\u00a0', ' ').replace(/\s+/g, ' ');
      expect(normalizedCode).to.match(/source\(\s*'finance_warehouse'\s*,\s*'payments_final'\s*\)/);
      expect(normalizedCode).to.contain(GENERATED_ORDER_ID_PROJECTION);
      expect(normalizedCode).to.contain(GENERATED_AMOUNT_PROJECTION);
    });
}
function clickCommandSlotNatively(slot: string): void {
  cy.get(`[data-slot="${slot}"]`)
    .should('be.enabled')
    .then(($button) => {
      ($button.get(0) as HTMLButtonElement).click();
    });
}

type ExpectedDbtNode = { id: string; name?: string; metadata: { dbt: Record<string, string> } };

function waitForPersistedNode(expected: ExpectedDbtNode, attempt = 0): Cypress.Chainable<unknown> {
  return readLiveGraphDraft().then<unknown>(({ status, body }) => {
    expect(status).to.equal(200);
    const draft = (body as { record?: { draft?: { nodes?: { id: string }[] } } }).record?.draft;
    const node = draft?.nodes?.find((candidate) => candidate.id === expected.id);
    if (node && Cypress._.isMatch(node, expected)) return;
    if (attempt >= 30)
      throw new Error(`Timed out waiting for persisted dbt configuration of ${expected.id}.`);
    return cy.wait(250).then(() => waitForPersistedNode(expected, attempt + 1));
  });
}

const workingTreePath = 'models/payments_model.sql';

function openReadOnlyDbtProjectCodeFile(path: string): void {
  cy.get('[data-slot="shell-project-code-command"]')
    .scrollIntoView()
    .should('be.visible')
    .and('not.have.attr', 'aria-disabled', 'true')
    .click();
  cy.get('[data-slot="canvas-code-main-tab"]')
    .should('be.visible')
    .and('have.attr', 'aria-selected', 'true');
  cy.get('[data-slot="canvas-code-workspace-surface"]', { timeout: 30_000 })
    .should('be.visible')
    .within(() => {
      cy.get('[data-slot="route-workbench-left-panel"]').should('have.length', 1);
      cy.get(`[data-slot="code-workspace-file-entry"][data-workspace-path="${path}"]`, {
        timeout: 30_000,
      })
        .should('be.visible')
        .click();
      cy.get('[data-testid="monaco-code-viewer"]', { timeout: 30_000 })
        .should('be.visible')
        .and('have.length', 1);
      cy.get('[data-testid="monaco-code-editor"]').should('not.exist');
      cy.get('[data-slot="code-working-tree-status"]')
        .should('be.visible')
        .and('contain.text', resolveCodeViewCopy().workingTreeReadOnlyLabel);
    });
}

function openAuthoringCanvas(): void {
  cy.viewport(1500, 900);
  visitWithLiveWorkspaceSession('/canvas');

  cy.contains('dbt authoring live', { timeout: 20_000 }).should('be.visible');
  cy.get('.react-flow__node[data-id="raw_orders"]')
    .should('be.visible')
    .and('contain.text', 'Raw Orders');
  cy.get('.react-flow__node[data-id="warehouse_payments"]')
    .should('be.visible')
    .and('contain.text', 'Warehouse Payments');
  cy.get('.react-flow__node[data-id="orders_model"]')
    .should('be.visible')
    .and('contain.text', 'Orders Model');
}

function configurePaymentSource(): void {
  openNodeWorkbench('warehouse_payments');
  replaceInput('dbt-package', 'finance analytics');
  replaceInput('dbt-source', 'finance warehouse');
  replaceInput('dbt-schema', 'finance_raw');
  replaceInput('dbt-table', 'payments final');
  clickButtonNatively(canvasViewCopy.inspectorApplyLabel);
  waitForPersistedNode({
    id: 'warehouse_payments',
    metadata: {
      dbt: {
        packageName: 'finance analytics',
        sourceName: 'finance_warehouse',
        schemaName: 'finance_raw',
        tableName: 'payments_final',
      },
    },
  });
  closeNodeWorkbench();
}

function configurePaymentModel(): void {
  openNodeWorkbench('orders_model');
  replaceInput('node-name', 'payments overview');
  cy.get('input[name="dbt-model-name"]').should('have.value', 'orders_model');
  replaceInput('dbt-model-name', 'payments_model');
  replaceInput('dbt-package', 'finance analytics');
  cy.get('select[name="dbt-materialized"]').should('be.enabled').select('table');
  cy.get('select[name="dbt-origin"]').should('be.enabled').select('warehouse_payments');
  closeNodeWorkbench();
  waitForPersistedNode({
    id: 'orders_model',
    name: 'payments overview',
    metadata: {
      dbt: {
        materialized: 'table',
        modelName: 'payments_model',
        selectedSourceId: 'warehouse_payments',
        packageName: 'finance analytics',
      },
    },
  });
  cy.get('.react-flow__node[data-id="orders_model"]').should('contain.text', 'Payments Overview');

  openNodeCodeWorkbench('orders_model');
  expectGeneratedModelSql();
  closeNodeWorkbench();
  cy.get('.react-flow__node[data-id="orders_model"]').should('contain.text', 'Payments Overview');
}

function verifyPlanAndPersistedSql(): void {
  clickPreviewExecutionPlan();
  cy.get('[data-testid="plan-preview-modal"]', { timeout: 30_000 }).should('be.visible');
  cy.contains(canvasViewCopy.planPreviewIdentityTitle).should('be.visible');
  cy.contains(canvasViewCopy.planPreviewPersistenceTitle).scrollIntoView().should('be.visible');
  cy.get('body').type('{esc}', { force: true });
  cy.get('[data-testid="plan-preview-modal"]').should('not.exist');

  readLiveWorkspaceFile(workingTreePath).then((fileResponse) => {
    expect(fileResponse.status).to.equal(200);
    const content = String((fileResponse.body as { content?: unknown }).content ?? '');

    expect(content).to.contain("{{ config(materialized='table') }}");
    expect(content).to.contain("{{ source('finance_warehouse', 'payments_final') }}");
    expect(content).to.contain(GENERATED_ORDER_ID_PROJECTION);
    expect(content).to.contain(GENERATED_AMOUNT_PROJECTION);
  });
}

function startAndInspectDbtRun(): void {
  clickCommandSlotNatively('shell-run-command');

  cy.location('pathname', { timeout: 20_000 })
    .should('match', /^\/runs\/[^/]+$/)
    .then((pathname) => {
      const runId = pathname.split('/').pop();
      expect(runId).to.be.a('string').and.not.to.equal('');

      readLiveRunSnapshot(runId!).then((snapshotResponse) => {
        expect(snapshotResponse.status).to.equal(200);
        expect((snapshotResponse.body as { runId: string }).runId).to.equal(runId);
      });

      readLiveRunEvents(runId!).then((eventsResponse) => {
        expect(eventsResponse.status).to.equal(200);
      });
    });

  cy.get('[data-slot="run-detail-tabs"]', { timeout: 20_000 }).should('exist');
}

function attemptReadOnlyEdit(): void {
  cy.intercept({ method: 'POST', pathname: '/workspace/files/**' }).as('projectCodeWrites');
  openReadOnlyDbtProjectCodeFile(workingTreePath);
  cy.get('[data-slot="canvas-code-workspace-surface"]').within(() => {
    cy.get('button').should(($buttons) => {
      const labels = [...$buttons].map((button) => button.textContent?.trim());
      expect(labels).not.to.include.members(['Save', 'Guardar']);
    });
    cy.get('[data-testid="monaco-code-viewer"]')
      .find('.view-lines')
      .should(($lines) => {
        const renderedCode = $lines
          .text()
          .replace(/\u00a0/g, ' ')
          .replace(/\s+/g, ' ');
        expect(renderedCode).to.contain(GENERATED_ORDER_ID_PROJECTION);
        expect(renderedCode).to.contain(GENERATED_AMOUNT_PROJECTION);
      });
    cy.get('[data-testid="monaco-code-viewer"] .view-line').first().click();
    cy.get('[data-testid="monaco-code-viewer"] textarea.inputarea')
      .should('have.prop', 'readOnly', true)
      .and('be.focused');
    cy.get('[data-testid="monaco-code-viewer"] textarea.inputarea').type(
      'blocked_generated_code_edit',
      { force: true, delay: 0 }
    );
    cy.get('[data-testid="monaco-code-viewer"] .view-lines').should(
      'not.contain.text',
      'blocked_generated_code_edit'
    );
  });
}

function verifyGeneratedFileIsReadOnly(): void {
  let inspectedRevision: string;

  visitWithLiveWorkspaceSession('/canvas');
  cy.contains('dbt authoring live', { timeout: 20_000 }).should('be.visible');
  cy.get('.react-flow__node[data-id="orders_model"]').should('contain.text', 'Payments Overview');
  openNodeCodeWorkbench('orders_model');
  cy.get('[data-slot="canvas-node-workbench-tab-code"]').should(
    'have.attr',
    'aria-selected',
    'true'
  );
  expectGeneratedModelSql();
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
  readLiveWorkspaceFile(workingTreePath).then(({ status, body }) => {
    expect(status).to.equal(200);
    inspectedRevision = (body as { contentSha256: string }).contentSha256;
    expect(inspectedRevision).to.match(/^[a-f0-9]{64}$/);
  });
  attemptReadOnlyEdit();
  readLiveWorkspaceFile(workingTreePath).then((response) => {
    expect(response.status).to.equal(200);
    const content = String((response.body as { content?: unknown }).content ?? '');
    expect((response.body as { contentSha256: string }).contentSha256).to.equal(inspectedRevision);
    expect(content).to.contain(GENERATED_ORDER_ID_PROJECTION);
    expect(content).to.contain(GENERATED_AMOUNT_PROJECTION);
  });
  cy.get('@projectCodeWrites.all').should('have.length', 0);
  cy.get('[data-slot="canvas-workspace-tab"]')
    .should('be.visible')
    .click()
    .should('have.attr', 'aria-selected', 'true');
  cy.get('[data-slot="canvas-workspace-surface"]').should('be.visible');
  cy.get('[data-slot="canvas-code-workspace-surface"]').should('not.be.visible');
}

function verifyExternalEditBlocksPreview(): void {
  replaceLiveWorkspaceFile(workingTreePath, EXTERNAL_MODEL_SQL);
  clickPreviewExecutionPlan();
  cy.contains(
    canvasViewCopy.planGraphModelSqlDivergenceMessageTemplate.replace('{path}', workingTreePath),
    { timeout: 30_000 }
  ).should('be.visible');
  cy.get('[data-testid="plan-preview-modal"]').should('not.exist');
  readLiveWorkspaceFile(workingTreePath).then((response) => {
    expect(response.status).to.equal(200);
    expect(String((response.body as { content?: unknown }).content ?? '')).to.equal(
      EXTERNAL_MODEL_SQL
    );
  });
}

describe('Canvas dbt authoring Code and Run live protected runtime', () => {
  beforeEach(function () {
    if (!hasLiveProtectedRuntimeEnv()) {
      this.skip();
      return;
    }

    seedLiveSelectedClosureDraft({
      dbtGraph: true,
      title: 'dbt authoring live',
    });
  });

  it('lets a user configure dbt-compatible models, inspect generated code, and execute', () => {
    openAuthoringCanvas();
    configurePaymentSource();
    configurePaymentModel();
    verifyPlanAndPersistedSql();
    startAndInspectDbtRun();
    verifyGeneratedFileIsReadOnly();
    verifyExternalEditBlocksPreview();
  });
});
