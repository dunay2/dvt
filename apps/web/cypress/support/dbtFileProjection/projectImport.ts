/** Drive real project validation and choose the file authority in a protected session. */
import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import { visitWithLiveWorkspaceSession } from '../liveProtectedRuntime';

export function visitDbtSurface(path: '/templates' | '/canvas'): void {
  cy.viewport(1500, 900);
  visitWithLiveWorkspaceSession(path, {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
    },
  });
  cy.get('#app-loading-screen', { timeout: 60_000 }).should('not.exist');
}

export function openDbtImport(root: string, canvas: string): void {
  visitDbtSurface('/canvas');
  cy.get('[data-slot="shell-project-code-command"]', { timeout: 60_000 })
    .should('be.visible')
    .should('not.have.attr', 'aria-disabled', 'true')
    .click();
  cy.get('[data-slot="canvas-workspace-import-dbt-project-command"]')
    .scrollIntoView()
    .should('be.visible')
    .click();
  cy.get('[data-slot="dbt-project-import-root"]').clear().type(root);
  cy.get('[data-slot="dbt-project-import-canvas-id"]').clear().type(canvas);
}

export function validateAndImport(root: string, canvas: string): void {
  cy.get('[data-slot="dbt-project-import-command"]').should('be.disabled');
  cy.get('[data-slot="dbt-project-validate-command"]').should('be.enabled').click();
  cy.get('[data-slot="dbt-project-import-dialog"]', { timeout: 120_000 })
    .should('contain.text', 'Ready to import')
    .and('contain.text', 'postgres');
  cy.get('[data-slot="dbt-project-import-command"]', { timeout: 120_000 })
    .should('be.enabled')
    .click();
  cy.location('search', { timeout: 120_000 })
    .should('contain', 'authority=dbt-project-files')
    .and('contain', 'canvasId=' + canvas)
    .and('contain', 'projectRoot=' + root);
}
