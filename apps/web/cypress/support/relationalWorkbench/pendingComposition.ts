/** Enter operation discovery through the existing inspector and semantic editor. */
import { stubStatefulCanvasDraftAuthoring } from '../canvasDraftAuthoring';
import { stubE2eJsonApi } from '../e2eApiStub';
import { E2E_PROJECT_WORKSPACE, stubShellBootstrapApis } from '../workspaceSession';

import { revealWorkbenchCard, setWorkbenchInputsOpen } from './navigation';

export function confirmPendingJoinFieldPair(join: string, key: string): void {
  cy.get(join).find('[data-slot="canvas-relational-join-diagnostic"]').as('pendingJoinDiagnostic');
  revealWorkbenchCard('@pendingJoinDiagnostic');
  cy.get('@pendingJoinDiagnostic').click();
  cy.get('[data-slot="canvas-staged-operation-reconfigure"]').click();
  cy.get('[data-slot="canvas-pending-join-compare-columns"]').click();
  cy.get('[data-slot="join-pair-left"]').contains('button', key).click();
  cy.get('[data-slot="join-pair-right"]').contains('button', key).click();
  cy.contains('button', 'Use this pair').click();
  cy.get('[data-slot="join-predicate-formula"] button[type="submit"]').should('be.enabled').click();
}

export function stubPendingComposition(type: 'string' | 'bigint' = 'string'): void {
  cy.viewport(1400, 900);
  stubShellBootstrapApis({ scopes: ['workspace:graph-draft:view', 'workspace:graph-draft:save'] });
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE],
  });
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: { dvt: { available: true } },
  });
  stubStatefulCanvasDraftAuthoring({
    substraitPendingComposition: true,
    substraitCompositionColumnType: type,
    title: 'Relational operation chooser',
  });
}
export function openPendingRelationalOperationChooser(): void {
  cy.get(
    '.react-flow__node[data-id="join-transform"] [data-slot="canvas-node-shell"]'
  ).rightclick();
  cy.contains('[data-slot="canvas-node-context-menu-item"]', /^(Properties|Propiedades)$/).click();
  cy.get('[data-slot="canvas-node-workbench-tab-general"]').should(
    'have.attr',
    'aria-selected',
    'true'
  );
  cy.get('[data-slot="canvas-node-workbench-overlay"]')
    .should('be.visible')
    .and('not.contain.text', 'Needs predicate');
  cy.get('[data-slot="canvas-node-workbench-general-content"]')
    .should('be.visible')
    .find('[data-slot="canvas-open-semantic-editor"]')
    .should('not.exist');
  cy.get('[data-slot="dvt-relational-operation-chooser"]').should('not.exist');
  cy.get(
    '[data-slot="canvas-node-workbench-header-actions"] [data-slot="canvas-open-semantic-editor"]'
  )
    .invoke('attr', 'aria-label')
    .should('match', /^(Open semantic editor|Abrir editor semántico)$/);
  cy.get(
    '[data-slot="canvas-node-workbench-header-actions"] [data-slot="canvas-open-semantic-editor"]'
  ).click();
  cy.get('[data-slot="canvas-node-workbench-overlay"]').should('not.exist');
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
  cy.get('[data-slot="canvas-relational-tree-workbench"]').should('be.visible');
  setWorkbenchInputsOpen(true);
  cy.contains('[data-slot="canvas-relational-tree-source"]', 'customers').click();
  cy.contains('[data-slot="canvas-relational-tree-source"]', 'orders').click();
  setWorkbenchInputsOpen(false);
  cy.get('[data-slot="canvas-operation-menu-trigger"]').click();
  cy.get('[role="listbox"]').should('be.visible');
}
