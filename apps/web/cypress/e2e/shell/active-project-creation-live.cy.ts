/** Owned concern: prove project and environment creation through the real protected runtime. */
import { createLiveProjectThroughUi } from '../../support/liveProjectAuthoring';
import {
  hasLiveProtectedRuntimeEnv,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';

const breadcrumb = '[data-slot="shell-workspace-breadcrumb"]';
const contextTrigger = '[data-slot="shell-workspace-scope-trigger"]';
const contextForm = '[data-slot="shell-workspace-scope-selector"]';

function openWorkspace(project: string): void {
  cy.get(contextTrigger).click();
  cy.get(contextForm).find('select[name="projectId"]').select(project);
  cy.get(contextForm).find('button[type="submit"]').click();
  cy.get(breadcrumb).should('contain.text', project);
  cy.get(contextForm).should('not.exist');
}

describe('Active project creation live vertical', () => {
  before(() => {
    expect(hasLiveProtectedRuntimeEnv(), 'protected project-creation runtime').to.equal(true);
  });

  it('creates an empty project, switches scope, and persists an inactive environment', () => {
    cy.viewport(1366, 768);
    const project = `Workspace context ${Date.now()}`;
    visitWithLiveWorkspaceSession('/canvas');
    cy.get('#app-loading-screen', { timeout: 30_000 }).should('not.exist');

    cy.get('[data-slot="shell-workspace-project-context"]')
      .invoke('text')
      .then((initialProject) => {
        createLiveProjectThroughUi(project).then((scope) => {
          cy.get('[data-slot="canvas-playground-empty-state"] h2').should('be.visible');
          cy.get('.react-flow__node').should('not.exist');
          openWorkspace(initialProject);
          openWorkspace(project);

          cy.intercept('POST', `**/projects/${scope.tenantId}/${scope.projectId}/environments`).as(
            'environment'
          );
          cy.get('[data-slot="left-navigation-rail"] a[href="/projects"]').click();
          cy.contains('[role="tab"]', /Environments|Entornos/).click();
          cy.contains('[role="tabpanel"] button', /Add environment|Añadir entorno/).click();
          cy.get('[role="tabpanel"] input[name="environmentId"]').type('qa');
          cy.get('[role="tabpanel"] form button[type="submit"]').click();
          cy.wait('@environment').its('response.statusCode').should('eq', 201);
          cy.contains('[role="tabpanel"] li', 'qa').should('be.visible');
          cy.get(breadcrumb).find('[aria-current="location"]').should('have.text', 'dev');
          cy.get(contextTrigger).click();
          cy.get(contextForm).find('select[name="environmentId"]').select('qa');
          cy.get(contextForm).find('button[type="submit"]').click();
          cy.get(breadcrumb).find('[aria-current="location"]').should('have.text', 'qa');
          cy.reload();
          cy.get(breadcrumb, { timeout: 30_000 })
            .find('[aria-current="location"]')
            .should('have.text', 'qa');
          cy.contains('[role="tabpanel"] li', 'qa')
            .invoke('text')
            .should('match', /Active|Activo/);
        });
      });
  });
});
