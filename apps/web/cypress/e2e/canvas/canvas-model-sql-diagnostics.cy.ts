/** Prove failed execution remains visible on the real SQL editor and Monaco markers. */
import { getE2eApiCalls, waitForE2eApiCall } from '../../support/e2eApiStub';
import { stubModelSqlAuthoring } from '../../support/modelSqlAuthoring';
import {
  openWorkbenchModel,
  visitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';

const panel = '[data-slot="canvas-model-sql"]';

describe('Model SQL execution diagnostics', () => {
  for (const [code, message] of [
    ['unknown_input', 'Input raw.client is outside the prepared Model context.'],
    ['unknown_type', 'Column pedidos.amount has no admitted canonical type.'],
  ]) {
    it(`shows ${code} once, preserves the SQL and exposes correlation details`, () => {
      const { model, prefix } = stubModelSqlAuthoring(true, () => ({
        statusCode: 422,
        body: {
          error: {
            type: 'unprocessable_entity',
            reason: 'invalid_model',
            details: {
              requestId: 'req-4032',
              diagnostics: [{ code, source: 'binding', message, startOffset: 7, endOffset: 14 }],
            },
          },
        },
      }));
      visitWorkbenchCanvas();
      openWorkbenchModel(model.id);
      cy.get('[data-slot="canvas-model-toolbar"] button[aria-label="Open Model SQL"]').click();
      cy.get(`${panel} .monaco-editor .view-lines`).should('contain.text', 'country');
      cy.contains(`${panel} button`, 'Execute').should('be.enabled').click();
      waitForE2eApiCall(`${prefix}/data-sample`, 'POST');
      cy.get(`${panel} [role="alert"]`)
        .should('have.length', 1)
        .and('contain.text', message)
        .and('be.visible');
      cy.get(`${panel} .squiggly-error`).should('exist');
      cy.get('[data-slot="canvas-model-data"] [role="alert"]').should('not.exist');
      cy.contains(`${panel} summary`, 'Technical details').click();
      cy.get(`${panel} details[open]`).should('contain.text', code).and('contain.text', 'req-4032');
      cy.contains(`${panel} button`, 'Copy details').should('be.visible');
      cy.get(`${panel} .monaco-editor .view-lines`).should('contain.text', 'country');
      cy.then(() => expect(getE2eApiCalls(`${prefix}/sql-compilation`, 'POST')).to.have.length(0));
    });
  }
});
