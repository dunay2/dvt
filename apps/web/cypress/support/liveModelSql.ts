/** Submit model SQL through the protected editor and follow its new semantic revision. */
import {
  ModelSqlCompilationRequestSchema,
  ModelSqlCompilationResponseSchema,
  ModelSqlContextResponseSchema,
  type ModelSqlCompilationResponse,
} from '@dvt/contracts';
import { sha256HexUtf8 } from '@dvt/crypto';
import type { Interception } from 'cypress/types/net-stubbing';

export const sqlPanel = '[data-slot="canvas-model-sql"]';

export function generateLiveModel(
  expectedSql?: string
): Cypress.Chainable<Extract<ModelSqlCompilationResponse, { status: 'valid' }>> {
  cy.contains(`${sqlPanel} button`, 'Generate Model').should('be.enabled').click();
  return cy.wait('@compileLiveModel', { timeout: 60_000 }).then(({ request, response }) => {
    const submitted = ModelSqlCompilationRequestSchema.parse(request.body);
    if (expectedSql !== undefined)
      expect(submitted.sql.replaceAll('\r\n', '\n')).to.equal(expectedSql.replaceAll('\r\n', '\n'));
    expect(response?.statusCode).to.equal(200);
    const result = ModelSqlCompilationResponseSchema.parse(response?.body);
    expect(result.sqlSha256).to.equal(sha256HexUtf8(submitted.sql));
    if (result.status !== 'valid') throw new Error(JSON.stringify(result.diagnostics));
    cy.get(sqlPanel).find('[role="alert"]').should('not.exist');
    return cy.wrap(result, { log: false });
  });
}

export function waitForEditedSqlContext(semanticSha: string): void {
  cy.get<Interception[]>('@liveSqlContext.all', { timeout: 60_000 }).should((requests) => {
    const refreshed = requests.some(({ response }) => {
      const context = ModelSqlContextResponseSchema.safeParse(response?.body);
      return context.success && context.data.semanticPlanSha256 === semanticSha;
    });
    expect(refreshed, 'SQL context for the applied semantic revision').to.equal(true);
  });
}

export function observeLiveModelSql(canvasId: string, modelId: string): void {
  const target = `**/workspace/graph/canvases/${canvasId}/transforms/${modelId}`;
  cy.intercept('GET', `${target}/sql-context?*`).as('liveSqlContext');
  cy.intercept({ method: 'POST', pathname: `${target}/sql-compilation` }).as('compileLiveModel');
}

export function openLiveJoinSql(): Cypress.Chainable<string> {
  cy.get('[data-slot="canvas-model-toolbar"] button[aria-label="Open Model SQL"]').click();
  return cy.wait('@liveSqlContext', { timeout: 60_000 }).then(({ response }) => {
    const context = ModelSqlContextResponseSchema.parse(response?.body);
    const seed = context.sql;
    if (seed == null) throw new Error(JSON.stringify(context.diagnostics));
    expect(seed).to.match(/\bJOIN\b/i);
    return seed;
  });
}
