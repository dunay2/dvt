/** Exercise bounded, instrumented previews and recovery against the live protected PostgreSQL workspace. */
import {
  CanvasPostgresExperimentHistorySchema,
  CanvasPostgresExperimentSchema,
  type DvtSubstraitSemanticDocumentV1,
} from '@dvt/contracts';
import {
  compileModelSqlSource,
  pgQualifiedColumnRef,
  pgRangeVar,
  pgComparison,
  resolvePostgresFieldType,
} from '@dvt/postgres-projection';

import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import { encodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { seedLiveSelectedClosureDraft } from '../../support/liveCanvasDraftAuthoring';
import {
  hasLiveProtectedRuntimeEnv,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import { openWorkbenchProperties } from '../../support/relationalWorkbench/navigation';
import { importSemanticModel, modelId } from '../../support/semanticLive/fixture';

function joinedOrders(): DvtSubstraitSemanticDocumentV1 {
  const inputs = ['client', 'orders'].map((table) => ({
    nodeId: 'source-' + table,
    sqlName: table,
    columns: (table === 'client' ? ['client_id', 'country'] : ['order_id', 'client_id']).map(
      (name) => ({
        id: name,
        name,
        type: resolvePostgresFieldType('text', true),
      })
    ),
    source: {
      names: ['raw', table],
      sourceRef: {
        schemaVersion: 'connected-source-ref.v1' as const,
        connectionRef: {
          schemaVersion: 'connection-ref.v1' as const,
          connectionId: 'local-postgres-proof',
          provider: 'postgres',
        },
        sourceObjectId: 'raw.' + table,
      },
    },
  }));
  const { document } = compileModelSqlSource(
    {
      SelectStmt: {
        op: 'SETOP_NONE',
        targetList: [
          { ResTarget: { val: pgQualifiedColumnRef('c', 'country') } },
          { ResTarget: { val: pgQualifiedColumnRef('o', 'order_id') } },
        ],
        fromClause: [
          {
            JoinExpr: {
              jointype: 'JOIN_LEFT',
              larg: pgRangeVar({ table: 'client', alias: 'c' }),
              rarg: pgRangeVar({ table: 'orders', alias: 'o' }),
              quals: pgComparison(
                '=',
                pgQualifiedColumnRef('c', 'client_id'),
                pgQualifiedColumnRef('o', 'client_id')
              ),
            },
          },
        ],
      },
    },
    { inputs }
  );
  return encodeDvtSubstraitSemanticDocument({
    ...document,
    sidecar: {
      ...document.sidecar,
      relations: document.sidecar.relations.map((row) =>
        row.sourceRef ? { ...row, displayName: row.sourceRef.sourceObjectId.slice(4) } : row
      ),
    },
  });
}

function openMeasurement(): void {
  cy.get('#app-loading-screen', { timeout: 30000 }).should('not.exist');
  openWorkbenchProperties(modelId);
  cy.get('[data-slot="canvas-node-workbench-tab-code"]').click();
  cy.get('[data-slot="canvas-experiment-open"]').should('be.visible').click();
}

function importModel(): DvtSubstraitSemanticDocumentV1 {
  const model = joinedOrders();
  seedLiveSelectedClosureDraft({ emptyCanvas: true });
  visitWithLiveWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'es' }, version: 0 })
      );
    },
  });
  cy.get('#app-loading-screen', { timeout: 30000 }).should('not.exist');
  importSemanticModel(model, { name: 'Clientes y pedidos', resultRelation: 'preview_comparison' });
  return model;
}

function verifyRecovered(data: unknown, requestId: string): void {
  const history = CanvasPostgresExperimentHistorySchema.parse(data);
  expect(history.experiments.map((item) => item.request.requestId)).to.deep.equal([requestId]);
  expect(history.experiments[0]?.attempts).to.have.length(10);
  expect(history.statements?.A).not.to.equal(history.statements?.B);
  cy.get('[data-slot="canvas-experiment-history"]').should('have.value', requestId);
  cy.get('[data-slot="canvas-experiment-provenance"] summary').click();
  for (const key of ['A', 'B'] as const) {
    cy.get('[data-slot="canvas-experiment-' + key + '"] pre').should(
      'have.text',
      history.statements![key]
    );
    cy.get('[data-slot="canvas-experiment-' + key + '"]').should(
      'contain.text',
      history.experiments[0]!.variants[key].semanticPlanSha256
    );
  }
}

describe('PostgreSQL model measurements', () => {
  beforeEach(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
    resetE2eApiStubs();
  });

  it('compares A and B on demand and recovers the exact SQL and attempts after reload without another execution', () => {
    cy.viewport(1280, 800);
    const model = importModel();
    cy.intercept('POST', '**/runs/start').as('run');
    cy.intercept('GET', '**/transforms/*/sql/experiments?*').as('history');
    cy.intercept('POST', '**/transforms/*/sql/experiments?*').as('measure');
    openMeasurement();
    cy.wait('@history').then(({ response }) =>
      expect(
        CanvasPostgresExperimentHistorySchema.parse(response?.body).experiments
      ).to.have.length(0)
    );
    cy.get('@measure.all').should('have.length', 0);
    cy.get('[data-slot="canvas-experiment-volume"]').type('200');
    cy.get('[data-slot="canvas-experiment-execute"]').click();
    let requestId: string;
    cy.wait('@measure', { responseTimeout: 45000 }).then(({ request, response }) => {
      const receipt = CanvasPostgresExperimentSchema.parse(response?.body);
      expect(request.body).not.to.have.property('sql');
      requestId = receipt.request.requestId;
      expect(requestId).to.equal(request.body.requestId);
      expect(receipt.variants.A.semanticPlanSha256).to.equal(model.semanticPlan.sha256);
      expect(receipt.variants.B.semanticPlanSha256).not.to.equal(model.semanticPlan.sha256);
      expect(receipt.observation?.snapshot.equivalence).to.equal('equal');
      expect(receipt.status).to.equal('completed');
      expect(receipt.attempts).to.have.length(10);
    });
    cy.wait('@history');
    cy.get('[data-slot="canvas-experiment-status"]').should('have.text', 'Completada');
    cy.get('[data-slot="canvas-experiment-dialog"]').should(
      'contain.text',
      'Evidencia insuficiente'
    );
    cy.get('[data-slot="canvas-experiment-attempts"] summary').click();
    cy.get('[data-slot="canvas-experiment-attempts"] tbody tr').should('have.length', 10);
    cy.get('[data-slot="canvas-experiment-dialog"]')
      .invoke('text')
      .should('match', /PostgreSQL \d+\.\d+/);
    cy.get('[data-slot="canvas-experiment-attempts"]').scrollIntoView();
    cy.screenshot('postgres-experiment-attempts');
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get('[data-slot="canvas-experiment-open"]').should('be.focused');
    cy.reload();
    openMeasurement();
    cy.wait('@history').then(({ response }) => {
      verifyRecovered(response?.body, requestId);
    });
    cy.get('@measure.all').should('have.length', 1);
    cy.get('@run.all').should('have.length', 0);
  });
});
