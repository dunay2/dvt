/** Expire the initial draft write and its bearer refresh at the protected boundary and keep the editor usable. */
import { WorkspaceGraphDraftReadResponseSchema } from '@dvt/contracts';

import { APPLICATION_LANGUAGE_STORAGE_KEY } from '../../../src/app/stores/applicationLanguageStore';
import { resolveCanvasViewCopy } from '../../../src/app/views/canvas/copy';
import { resetE2eApiStubs } from '../../support/e2eApiStub';
import { seedLiveSelectedClosureDraft } from '../../support/liveCanvasDraftAuthoring';
import {
  hasLiveProtectedRuntimeEnv,
  readLiveGraphDraft,
  visitWithLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import { livePostgresDatabaseName } from '../../support/liveWarehouseSourceImport';
import { assertDraftWrites } from '../../support/modelPersistence';
import { openWorkbenchProperties } from '../../support/relationalWorkbench/navigation';

const model = 'dvt-transform-1';
const input = 'input[name="node-name"]';
const copy = resolveCanvasViewCopy('es');

function openTestModel(): void {
  resetE2eApiStubs();
  cy.viewport(1500, 980);
  seedLiveSelectedClosureDraft({
    authoringGenerated: true,
    terminalTransformPreview: true,
    sourceDatabaseName: livePostgresDatabaseName(),
    terminalTransformResultTarget: { schema: 'public', relation: 'draft_feedback' },
    title: 'Recover an interrupted edit',
  });
  visitWithLiveWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        APPLICATION_LANGUAGE_STORAGE_KEY,
        JSON.stringify({ state: { language: 'es' }, version: 0 })
      );
    },
  });
  cy.get('.react-flow__pane', { timeout: 20000 }).should('be.visible');
  cy.get('.react-flow__controls-fitview').click();
  openWorkbenchProperties(model);
  cy.get('[data-slot="canvas-node-workbench-tab-general"]').click();
}

function applyTitle(title: string): void {
  cy.get(input).clear().type(title);
  cy.contains('[data-slot="canvas-node-workbench-panel"] button', copy.inspectorApplyLabel)
    .should('be.enabled')
    .click();
  cy.get(input).focus();
}

function savedTitle(): Cypress.Chainable<string> {
  return readLiveGraphDraft().then(({ body }) => {
    const response = WorkspaceGraphDraftReadResponseSchema.parse(body);
    if (response.kind !== 'ok' || !response.record) throw new Error('Expected the protected draft');
    const name = response.record.draft.nodes.find((node) => node.id === model)?.name;
    if (!name) throw new Error('Expected the saved model');
    return name;
  });
}

describe('Protected draft failure and recovery', () => {
  it('retains the input through a real 401 and persists the next edit only once', () => {
    if (!hasLiveProtectedRuntimeEnv()) throw new Error('Protected workspace is required');
    openTestModel();
    savedTitle().then((original) => {
      // Only the local session service is unavailable. The real API rejects both writes.
      cy.clock(Date.UTC(2100, 0, 1), ['Date']);
      cy.intercept('POST', '**/__dvt/local-protected-runtime/token', {
        statusCode: 503,
        headers: { 'Access-Control-Allow-Origin': '*' },
      }).as('refresh');
      applyTitle('Pendiente');
      cy.wait('@refresh').its('response.statusCode').should('equal', 503);
      cy.wait('@refresh').its('response.statusCode').should('equal', 503);
      assertDraftWrites(2);
      cy.contains('[data-slot="canvas-draft-save-status"]', copy.workspaceSignInHint).should(
        'be.visible'
      );
      cy.get(input).should('have.value', 'Pendiente').and('have.focus');
      savedTitle().should('equal', original);
      cy.clock().then((clock) => clock.restore());
      applyTitle('Ventas revisadas');
      assertDraftWrites(3);
      cy.get('[data-slot="canvas-draft-save-status"][data-tone="danger"]').should('not.exist');
      savedTitle().should('equal', 'Ventas revisadas');
      cy.reload();
      cy.get(`.react-flow__node[data-id="${model}"]`, { timeout: 20000 }).should(
        'contain.text',
        'Ventas Revisadas'
      );
    });
  });
});
