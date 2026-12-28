/** Proves the active DVT Canvas imports a real PostgreSQL source into its governed draft. */
import {
  workspaceNodeDefinitionId,
  type WorkspaceGraphAuthoringDraft,
  type WorkspaceGraphDraftScope,
} from '@dvt/contracts';

import {
  clickCanvasAddCatalogAction,
  clickCanvasContextMenuAction,
  openCanvasContextMenuAt,
} from '../../support/canvasExecutionSelection';
import { skipWhenFirstAuthoringLiveEnvIsMissing } from '../../support/canvasFirstAuthoring';
import {
  previewRegisteredSource,
  otherProject,
  inspectRegisteredSourceFiles,
} from '../../support/dbtFileProjection/registeredSources';
import { createLiveProjectThroughUi } from '../../support/liveProjectAuthoring';
import {
  readLiveGraphDraft,
  readLiveWorkspaceFile,
  resolveLiveWorkspaceSession,
} from '../../support/liveProtectedRuntime';
import {
  expectedLivePostgresSourceName,
  importLivePostgresSource,
  livePostgresDatabaseName,
  placeRegisteredSource,
} from '../../support/liveWarehouseSourceImport';
import { openWorkbenchProperties } from '../../support/relationalWorkbench/navigation';
import { openExplorerPanel } from '../../support/workbenchExplorer';
import { seedE2eWorkspaceSession } from '../../support/workspaceSession';

function panCanvasViewport(): void {
  cy.get('[data-testid="canvas-viewport"] .react-flow__pane').then(($pane) => {
    const bounds = $pane[0]!.getBoundingClientRect();
    const start = { x: bounds.right - 100, y: bounds.top + bounds.height / 2 };
    const end = { x: start.x - 120, y: start.y - 80 };
    cy.window().then((window) => {
      const event = (point: { x: number; y: number }, buttons: number): MouseEventInit => ({
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons,
        clientX: point.x,
        clientY: point.y,
        view: window,
      });
      $pane[0]!.dispatchEvent(new window.MouseEvent('mousedown', event(start, 1)));
      window.dispatchEvent(new window.MouseEvent('mousemove', event(end, 1)));
      window.dispatchEvent(new window.MouseEvent('mouseup', event(end, 0)));
    });
  });
}

function assertSourceCoversDropPoint(instanceId: string, point: { x: number; y: number }): void {
  cy.get(`.react-flow__node[data-id="${instanceId}"]`)
    .should('be.visible')
    .should(($node) => {
      const bounds = $node[0]!.getBoundingClientRect();
      expect(bounds.left).to.be.at.most(point.x);
      expect(bounds.right).to.be.at.least(point.x);
      expect(bounds.top).to.be.at.most(point.y);
      expect(bounds.bottom).to.be.at.least(point.y);
    });
}

function zoomAndPanSourceViewport(instanceId: string): void {
  const node = `.react-flow__node[data-id="${instanceId}"]`;
  cy.get(node)
    .should('be.visible')
    .then(($node) => {
      const initialWidth = $node[0]!.getBoundingClientRect().width;
      cy.get('[data-testid="canvas-viewport"] .react-flow__controls-zoomout').click();
      cy.get(node).should(($zoomed) =>
        expect($zoomed[0]!.getBoundingClientRect().width).to.be.lessThan(initialWidth - 1)
      );
    });
  cy.get(node).then(($node) => {
    const beforePan = $node[0]!.getBoundingClientRect();
    panCanvasViewport();
    cy.get(node).should(($panned) => {
      const afterPan = $panned[0]!.getBoundingClientRect();
      expect(afterPan.left).to.be.lessThan(beforePan.left - 60);
      expect(afterPan.top).to.be.lessThan(beforePan.top - 40);
    });
  });
}

type RegisteredSource = Readonly<{ id: string; session: WorkspaceGraphDraftScope }>;

function placeSourceOnExistingChild(
  { id: sourceId, session: scope }: RegisteredSource,
  instanceId: string
): Cypress.Chainable<string> {
  return cy
    .get(`.react-flow__node[data-id="${instanceId}"]`)
    .find('[data-slot="graph-node-source-identity-trigger"]')
    .should('be.visible')
    .then(($child) => {
      const target = $child[0]!;
      const bounds = target.getBoundingClientRect();
      const point = { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
      return cy.get('[data-testid="canvas-viewport"] .react-flow__pane').then(($pane) => {
        const viewport = $pane[0]!.getBoundingClientRect();
        expect(point.x).to.be.within(viewport.left, viewport.right);
        expect(point.y).to.be.within(viewport.top, viewport.bottom);
        return placeRegisteredSource(sourceId, scope, {
          position: { x: point.x - viewport.left, y: point.y - viewport.top },
          dropTarget: target,
        }).then((secondId) => {
          expect(secondId).not.to.equal(instanceId);
          assertSourceCoversDropPoint(secondId, point);
          return cy.wrap(secondId, { log: false });
        });
      });
    });
}

function savedDraft(
  scope: WorkspaceGraphDraftScope
): Cypress.Chainable<WorkspaceGraphAuthoringDraft> {
  return readLiveGraphDraft(scope).then(({ body, status }) => {
    expect(status).to.equal(200);
    return (body as { record: { draft: WorkspaceGraphAuthoringDraft } }).record.draft;
  });
}

function assertSourcePlacementRoundTrip(
  scope: WorkspaceGraphDraftScope,
  {
    firstId,
    secondId,
    firstSavedPosition,
  }: Readonly<{
    firstId: string;
    secondId: string;
    firstSavedPosition: { x: number; y: number } | undefined;
  }>
): void {
  savedDraft(scope).then((saved) => {
    expect(saved.nodeIds).to.have.length(2);
    expect(saved.nodePositions[firstId]).to.deep.equal(firstSavedPosition);
    const secondSavedPosition = saved.nodePositions[secondId];
    expect(secondSavedPosition).not.to.equal(undefined);
    cy.reload();
    cy.get(`.react-flow__node[data-id="${secondId}"]`, { timeout: 20_000 }).should('be.visible');
    savedDraft(scope).then((reloaded) => {
      expect(reloaded.nodePositions[firstId]).to.deep.equal(firstSavedPosition);
      expect(reloaded.nodePositions[secondId]).to.deep.equal(secondSavedPosition);
    });
  });
}

function registeredSource(session: WorkspaceGraphDraftScope): Cypress.Chainable<RegisteredSource> {
  cy.get('[data-slot="canvas-playground-template-choice"]', { timeout: 20_000 })
    .should('have.length', 1)
    .should('be.enabled')
    .click();
  cy.get('[data-testid="canvas-viewport"]', { timeout: 20_000 }).should('be.visible');

  openCanvasContextMenuAt(420, 280);
  clickCanvasContextMenuAction('open-add-node-catalog');
  clickCanvasAddCatalogAction('open-source-import', 'dvt:source');
  importLivePostgresSource();

  return savedDraft(session).then((draft) => {
    expect(draft.nodeIds).to.deep.equal([]);
    expect(draft.nodePositions).to.deep.equal({});
    const sources = draft.nodes.filter((node) => node.kind === 'dvt:source');
    expect(sources).to.have.length(1);
    expect(sources[0]?.metadata).to.have.nested.property(
      'connectedSourceRef.sourceObjectId',
      `relation/${livePostgresDatabaseName()}/public/source_1`
    );
    return { id: sources[0]!.id, session };
  });
}

function inspectWithoutPlacement({ session, id }: RegisteredSource): void {
  cy.get(`[data-slot="canvas-explorer-panel"] [data-element-id="${id}"]:visible`, {
    timeout: 20_000,
  }).should('have.length', 1);
  cy.get('.react-flow__node').should('not.exist');
  cy.reload();
  openExplorerPanel('connections');
  cy.get(`[data-element-id="${id}"]:visible`, { timeout: 20_000 }).should('be.visible');
  cy.get('.react-flow__node').should('not.exist');
  const canceledTransfer = new DataTransfer();
  cy.get(`[data-slot="canvas-explorer-panel"] [data-element-id="${id}"]:visible`)
    .trigger('dragstart', { dataTransfer: canceledTransfer })
    .trigger('dragend', { dataTransfer: canceledTransfer });
  cy.get('.react-flow__node').should('not.exist');
  // Catalogue inspection must never create the occurrence subsequently proved by drag.
  cy.get(`[data-slot="canvas-explorer-panel"] [data-element-id="${id}"]:visible`).click();
  cy.get('[data-slot="canvas-node-workbench-panel"]').should('be.visible');
  cy.contains('[data-slot="canvas-node-workbench-panel"] [role="tab"]', 'Overview').should(
    'have.attr',
    'data-state',
    'active'
  );
  cy.get('.react-flow__node').should('not.exist');
  savedDraft(session).then((inspected) => {
    expect(inspected.nodeIds).to.deep.equal([]);
    expect(inspected.nodePositions).to.deep.equal({});
  });
  cy.get('[data-slot="canvas-node-workbench-close"]').click();
}

function placeTwoInstances(source: RegisteredSource): void {
  const { session, id } = source;
  placeRegisteredSource(id, session).then((instanceId) => {
    cy.get(`.react-flow__node[data-id="${instanceId}"]`).should('be.visible');
    openWorkbenchProperties(instanceId);
    cy.get('[data-slot="canvas-node-workbench-close"]').click();
    savedDraft(session).then((saved) => {
      const firstSavedPosition = saved.nodePositions[instanceId];
      expect(firstSavedPosition).not.to.equal(undefined);
      zoomAndPanSourceViewport(instanceId);
      placeSourceOnExistingChild(source, instanceId).then((secondId) => {
        assertSourcePlacementRoundTrip(session, {
          firstId: instanceId,
          secondId,
          firstSavedPosition,
        });
        cy.wrap(secondId).as('upperSourceId');
      });
    });
    cy.get(`.react-flow__node[data-id="${instanceId}"]`, { timeout: 20_000 }).should('be.visible');
    cy.get('.react-flow__node').should('have.length', 2);
    openExplorerPanel('resources');
    cy.get(`[data-slot="canvas-explorer-panel"] [data-element-id="${id}"]:visible`).should(
      'not.exist'
    );
    openExplorerPanel('connections');
    cy.get(`[data-slot="canvas-explorer-panel"] [data-element-id="${id}"]:visible`).should(
      'have.length',
      1
    );
  });
}

function registerAnotherSource(
  session: WorkspaceGraphDraftScope,
  placedDraft: WorkspaceGraphAuthoringDraft,
  other: WorkspaceGraphDraftScope
): void {
  expect(
    placedDraft.nodes.filter((node) => workspaceNodeDefinitionId(node) != null)
  ).to.have.length(2);
  // Public Fit leaves a viewport margin for the same background Add gesture after pan/reload.
  cy.get('[data-testid="canvas-viewport"] .react-flow__controls-fitview').click();
  cy.get('[data-testid="canvas-viewport"] .react-flow__pane').dblclick('topRight');
  clickCanvasAddCatalogAction('open-source-import', 'dvt:source');
  importLivePostgresSource({ kind: 'graph-draft' }, 'after-placement');
  savedDraft(session).then((saved) => {
    expect(saved.nodeIds).to.deep.equal(placedDraft.nodeIds);
    expect(saved.nodePositions).to.deep.equal(placedDraft.nodePositions);
    expect(saved.edges).to.deep.equal(placedDraft.edges);
    expect(saved.nodes.slice(0, placedDraft.nodes.length)).to.deep.equal(placedDraft.nodes);
    const definitions = saved.nodes.filter(
      (node) => node.kind === 'dvt:source' && workspaceNodeDefinitionId(node) == null
    );
    expect(definitions).to.have.length(2);
    expect(saved.nodes).to.have.length(placedDraft.nodes.length + 1);
    // The second drop deliberately covers the first occurrence.
    cy.get<string>('@upperSourceId').then((instanceId) => {
      expect(placedDraft.nodeIds).to.include(instanceId);
      previewRegisteredSource(session, instanceId, other);
    });
    cy.get('.react-flow__node').should('have.length', 2);
  });
}

function verifySourceYaml(
  session: WorkspaceGraphDraftScope,
  other: WorkspaceGraphDraftScope
): void {
  cy.then(() => readLiveWorkspaceFile('models/sources/src_public.yml', session)).then(
    (response) => {
      expect(response.status).to.equal(200);
      const content = (response.body as { content: string }).content;
      expect(content).to.contain(`name: ${expectedLivePostgresSourceName()}`);
      expect(content).to.contain(`name: ${expectedLivePostgresSourceName('after-placement')}`);
      expect(content).to.contain('schema: public');
      expect(content).to.contain('name: source_1');
      expect(content).to.contain('order_id');
      expect(content).to.contain('customer');
      expect(content).to.contain('amount');
      inspectRegisteredSourceFiles(session, content, other);
    }
  );
  cy.contains('Stale version').should('not.exist');
}

function freshCanvas(): Cypress.Chainable<{
  session: WorkspaceGraphDraftScope;
  other: WorkspaceGraphDraftScope;
}> {
  cy.visit('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.clear();
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
      Object.defineProperty(window.navigator, 'language', {
        configurable: true,
        value: 'en-US',
      });
      seedE2eWorkspaceSession(window, resolveLiveWorkspaceSession());
    },
  });
  cy.get('#app-loading-screen', { timeout: 30_000 }).should('not.exist');
  return otherProject().then((other) =>
    createLiveProjectThroughUi(`Source registration ${Date.now()}`).then((scope) =>
      readLiveGraphDraft(scope, { failOnStatusCode: false })
        .its('status')
        .should('eq', 404)
        .then(() => ({ session: scope, other }))
    )
  );
}

describe('Canvas Source Import live', () => {
  beforeEach(function () {
    skipWhenFirstAuthoringLiveEnvIsMissing(this);
  });

  it('registers isolated sources, previews placed rows and reopens their YAML as a dbt project', () => {
    freshCanvas().then(({ session, other }) => {
      registeredSource(session).then((source) => {
        inspectWithoutPlacement(source);
        placeTwoInstances(source);
      });
      savedDraft(session).then((draft) => registerAnotherSource(session, draft, other));
      verifySourceYaml(session, other);
    });
  });
});
