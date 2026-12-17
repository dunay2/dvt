/** Owned concern: prove externally loaded startup styles keep the pending gate operable. */
import { buildCanvasDraftReadResponse } from '../../support/canvasDraftAuthoring';
import { stubE2eApi, waitForE2eApiCall } from '../../support/e2eApiStub';
import { visitCanvasWithPendingCapabilities } from '../../support/startupReadiness';
import { E2E_WORKSPACE_SESSION, stubShellBootstrapApis } from '../../support/workspaceSession';

describe('Startup stylesheet loading', () => {
  beforeEach(() => {
    cy.viewport(360, 480);
    stubShellBootstrapApis();
  });

  it('loads external startup styles and replaces each pending message in place', () => {
    let releaseDraft!: () => void;
    const pendingDraft = new Promise<void>((resolve) => {
      releaseDraft = resolve;
    });
    stubE2eApi('GET', '/workspace/graph/draft', async () => {
      await pendingDraft;
      return { body: buildCanvasDraftReadResponse(E2E_WORKSPACE_SESSION) };
    });
    const releaseCapabilities = visitCanvasWithPendingCapabilities();
    const message = '#app-loading-steps li:visible';
    const initial = { messageTop: 0, progressTop: 0 };
    waitForE2eApiCall('/capabilities', 'GET');
    cy.document().should((document) => {
      const stylesheets = Array.from(
        document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
      );
      expect(stylesheets.slice(0, 2).map(({ href }) => new URL(href).pathname)).to.deep.equal([
        '/cascade-layers.css',
        '/app-bootstrap-screen.css',
      ]);
      const bootstrapSheet = stylesheets[1]!.sheet;
      expect(bootstrapSheet, 'actual public startup stylesheet').not.to.be.null;
      expect(bootstrapSheet!.disabled, 'active startup stylesheet').to.equal(false);
      expect(bootstrapSheet!.cssRules.length, 'loaded startup CSS rules').to.be.greaterThan(0);
    });
    cy.get('#app-loading-screen')
      .should('be.visible')
      .and('not.have.attr', 'data-state', 'complete')
      .should(($screen) => {
        const screen = $screen[0]!;
        const bounds = screen.getBoundingClientRect();
        const viewport = screen.ownerDocument.documentElement;
        expect(bounds.left).to.be.at.most(0);
        expect(bounds.top).to.be.at.most(0);
        expect(bounds.right).to.be.at.least(viewport.clientWidth);
        expect(bounds.bottom).to.be.at.least(viewport.clientHeight);
      });
    cy.get('#app-loading-status').should('be.visible');
    cy.get('#app-loading-title').should('be.visible');
    cy.get(message)
      .should('have.length', 1)
      .and('have.attr', 'data-bootstrap-step', 'capabilities');
    cy.get('#app-loading-status').then(($status) => {
      const progress = $status.find('progress')[0]!.getBoundingClientRect();
      const current = $status.find(message)[0]!.getBoundingClientRect();
      const timestamp = $status.find('#app-loading-build-date')[0]!.getBoundingClientRect();
      expect(progress.top).to.be.greaterThan(current.bottom);
      expect(progress.top).to.be.greaterThan(timestamp.bottom);
      expect(timestamp.width).to.be.greaterThan(0);
      expect(timestamp.right).to.be.at.most(360);
      initial.messageTop = current.top;
      initial.progressTop = progress.top;
    });
    cy.get('#app-loading-status').screenshot('raven-startup-narrow');
    cy.then(releaseCapabilities);
    waitForE2eApiCall('/workspace/graph/draft', 'GET');
    cy.get(message).should('have.length', 1).and('have.attr', 'data-bootstrap-step', 'route');
    cy.get('#app-loading-status').should(($status) => {
      expect($status.find(message)[0]!.getBoundingClientRect().top).to.equal(initial.messageTop);
      expect($status.find('progress')[0]!.getBoundingClientRect().top).to.equal(
        initial.progressTop
      );
    });
    cy.then(releaseDraft);
    cy.get('#app-loading-screen').should('not.exist');
  });
});
