/** Owned concern: prove Canvas project snapshot browser export, import rejection, and reload round trip. */
import { stubStatefulCanvasDraftAuthoring } from '../../support/canvasDraftAuthoring';
import {
  clickCanvasAddCatalogAction,
  clickCanvasContextMenuAction,
  openCanvasContextMenuAt,
} from '../../support/canvasExecutionSelection';
import {
  resetE2eApiStubs,
  getE2eApiCalls,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import { pressNativeKey } from '../../support/nativeKeyboard';
import {
  E2E_PROJECT_WORKSPACE,
  E2E_WORKSPACE_SESSION,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

describe('Canvas project snapshot round trip', () => {
  function stubRuntimeCapabilities(): void {
    resetE2eApiStubs();
    stubShellBootstrapApis();
    stubE2eJsonApi('GET', '/workspace/context', {
      defaultWorkspace: E2E_PROJECT_WORKSPACE,
      availableWorkspaces: [E2E_PROJECT_WORKSPACE],
    });
    stubE2eJsonApi('GET', '/capabilities', {
      apiVersion: '1.0.0',
      minFrontendVersion: '0.0.1',
      plugins: {
        dvt: { available: true },
      },
    });
  }

  function visitReadyCanvas(): void {
    visitWithE2eWorkspaceSession('/canvas');
    waitForE2eApiCall('/healthz', 'GET');
    waitForE2eApiCall('/readyz', 'GET');
    waitForE2eApiCall('/version', 'GET');
    waitForE2eApiCall('/db/ready', 'GET');
    waitForE2eApiCall('/capabilities', 'GET');
    waitForE2eApiCall('/workspace/graph/draft', 'GET');
  }

  function addSqlTransformNode(): void {
    openCanvasContextMenuAt(360, 260);
    clickCanvasContextMenuAction('open-add-node-catalog');
    clickCanvasAddCatalogAction('create-node', 'dvt:transform');
  }

  function openViewMenuIfClosed(): void {
    cy.get('body').then(($body) => {
      if ($body.find('[data-slot="canvas-workspace-import-input"]').length === 0) {
        cy.get('[data-slot="shell-menu-trigger"]').click();
      }
    });
  }

  function clickVisibleWorkspaceExportSnapshotCommand(): void {
    cy.get('[data-slot="canvas-workspace-export-command"]')
      .should('have.length', 1)
      .scrollIntoView()
      .should('be.visible')
      .should(($command) => {
        expect($command.attr('data-disabled'), 'enabled export command').to.be.undefined;
      });
    cy.get('[data-slot="canvas-workspace-export-command"]').click();
  }

  function assertSnapshotSelectionClosedView(): void {
    cy.get('[data-slot="canvas-workspace-import-input"]').should('not.exist');
    cy.get('[data-slot="shell-menu-trigger"]')
      .should('have.attr', 'aria-expanded', 'false')
      .and('be.focused');
  }

  function waitForDraftSaveCount(expectedCount: number): void {
    cy.wrap(null).should(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(expectedCount);
    });
  }

  it('creates, closes and reopens a saved Canvas in the top workspace strip', () => {
    stubRuntimeCapabilities();
    stubStatefulCanvasDraftAuthoring({ emptyCanvas: true });
    visitReadyCanvas();
    const top = '[data-slot="shell-active-canvas-identity"]';
    const documentTab = (name: string): Cypress.Chainable<JQuery<HTMLElement>> =>
      cy.contains(top + ' [role="tab"]', name);
    documentTab('Sales canvas').should('have.attr', 'aria-selected', 'true');
    cy.get('[data-slot="canvas-new"]').focus().should('be.focused');
    pressNativeKey('Enter');
    cy.get('[data-slot="canvas-new"]').should('have.attr', 'aria-expanded', 'true');
    cy.get('[data-slot="canvas-create-document"]').should('be.focused');
    pressNativeKey('Escape');
    cy.get('[data-slot="canvas-new"]').should('be.focused').click();
    cy.get('[data-slot="canvas-create-document"]').click();
    cy.get('[data-slot="canvas-document-name-form"] input').type('Forecast');
    cy.get('[data-slot="canvas-document-name-form"] button[type="submit"]').click();
    documentTab('Forecast').should('have.attr', 'aria-selected', 'true');
    documentTab('Sales canvas').click();
    documentTab('Sales canvas').should('have.attr', 'aria-selected', 'true');
    documentTab('Forecast').click();
    documentTab('Forecast').should('have.attr', 'aria-selected', 'true');
    documentTab('Forecast').should('be.focused');
    cy.press(Cypress.Keyboard.Keys.DELETE);
    documentTab('Sales canvas').should('have.attr', 'aria-selected', 'true');
    documentTab('Forecast').should('not.exist');
    cy.get('[data-slot="canvas-explorer-canvases"]').should('not.exist');
    openViewMenuIfClosed();
    cy.get('[data-slot="canvas-workspace-canvases-command"]').focus().type('{rightarrow}');
    cy.contains('[role="menuitemradio"]', 'Forecast').click();
    documentTab('Forecast').should('have.attr', 'aria-selected', 'true');
  });

  it('exports a saved project snapshot and imports it into a clean workspace draft', () => {
    const downloadPath = `${Cypress.config('downloadsFolder')}/sales-canvas-project-snapshot.json`;

    stubRuntimeCapabilities();
    stubStatefulCanvasDraftAuthoring({ emptyCanvas: true });
    visitReadyCanvas();

    addSqlTransformNode();
    cy.get('.react-flow__node[data-id="dvt-transform-1"]').should('be.visible');
    waitForDraftSaveCount(1);
    cy.get('[data-slot="shell-menu-trigger"]').click();
    clickVisibleWorkspaceExportSnapshotCommand();

    cy.readFile(downloadPath).then((contents) => {
      const snapshot = (typeof contents === 'string' ? JSON.parse(contents) : contents) as {
        format: string;
        schemaVersion: number;
        canvas: { title: string };
        project: { tenantId: string; projectId: string; environmentId: string };
        draft: { nodeIds: string[]; nodePositions: Record<string, { x: number; y: number }> };
      };
      expect(snapshot.format).to.equal('dvt.project-snapshot');
      expect(snapshot.schemaVersion).to.equal(1);
      expect(snapshot.canvas.title).to.equal('Sales canvas');
      expect(snapshot.project).to.deep.include(E2E_WORKSPACE_SESSION);
      expect(snapshot.draft.nodeIds).to.include('dvt-transform-1');
      expect(snapshot.draft.nodePositions['dvt-transform-1']).to.include.keys(['x', 'y']);
      expect(snapshot.draft.nodePositions['dvt-transform-1']?.x).to.be.a('number');
      expect(snapshot.draft.nodePositions['dvt-transform-1']?.y).to.be.a('number');
    });

    cy.then(() => {
      stubRuntimeCapabilities();
      stubStatefulCanvasDraftAuthoring({ emptyCanvas: true });
    });
    visitReadyCanvas();

    cy.contains('.react-flow__node', 'model_orders').should('not.exist');
    openViewMenuIfClosed();
    cy.get('[data-slot="canvas-workspace-export-command"]').should(($command) => {
      expect($command.attr('data-disabled'), 'settled initial draft').to.be.undefined;
    });
    let saveCountBeforeRejectedImport = 0;
    cy.then(() => {
      saveCountBeforeRejectedImport = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
    });
    cy.get('[data-slot="canvas-workspace-import-input"]').selectFile(
      {
        contents: Cypress.Buffer.from('{not-json'),
        fileName: 'bad-project-snapshot.json',
        mimeType: 'application/json',
      },
      { force: true }
    );
    assertSnapshotSelectionClosedView();
    cy.then(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(
        saveCountBeforeRejectedImport
      );
    });

    openViewMenuIfClosed();
    cy.get('[data-slot="canvas-workspace-import-input"]').selectFile(downloadPath, {
      force: true,
    });
    assertSnapshotSelectionClosedView();
    cy.then(() => waitForDraftSaveCount(saveCountBeforeRejectedImport + 1));

    visitReadyCanvas();

    cy.contains('Sales canvas').should('be.visible');
    cy.get('.react-flow__node[data-id="dvt-transform-1"]').should('be.visible');
  });
});
