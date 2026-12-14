/** UI contracts registered in the admitted terminal proof; one browser/runtime bootstrap. */
import { asIsoUtcString } from '@dvt/contracts';
import { SourceDataSampleResponseSchema, TransformDataSampleResponseSchema } from '@dvt/contracts';

import { stubStatefulCanvasDraftAuthoring } from '../../support/canvasDraftAuthoring';
import {
  getE2eApiCalls,
  stubE2eApi,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import { openWorkbenchModel } from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';
import { hoverWorkbenchCard } from '../../support/relationalWorkbench/pointer';
import {
  E2E_PROJECT_WORKSPACE,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

const sourcePath = '/workspace/warehouse/connections/local-postgres-proof/source-data-sample';
const transformPath =
  /\/workspace\/graph\/canvases\/[^/]+\/transforms\/dvt-transform-1\/data-sample/;
const sample = {
  contractVersion: 1,
  columns: [{ name: 'customer', type: 'string', nullable: false }],
  rows: [{ values: ['Ada'] }],
  limit: 20,
  truncated: false,
};

function createSampleRows(
  value: string,
  count: number,
  extraValues: readonly string[] = []
): typeof sample.rows {
  return Array.from({ length: count }, (_, index) => ({
    values: [index === 0 ? value : `${value} ${index + 1}`, ...extraValues],
  }));
}

function proveResizableDataGrid(
  host: string,
  screenshot: string,
  posture: 'fits' | 'scrolls'
): void {
  const handle = '#app-shell-bottom-drawer-resize-handle';
  const grid = `${host} [data-slot="bottom-operational-data-grid"]`;
  const value = `${host} [data-slot="bottom-operational-data-value"]`;
  const fullyVisible = ($element: JQuery<HTMLElement>): void => {
    const element = $element[0];
    if (element === undefined) throw new Error('Expected the visible data-grid element.');
    const bounds = element.getBoundingClientRect();
    const container = element.closest(host);
    if (container === null) throw new Error('Expected the data-grid host.');
    const panel = container.getBoundingClientRect();
    const tableFrame =
      element
        .closest('[data-slot="bottom-operational-data-table-frame"]')
        ?.getBoundingClientRect() ?? panel;
    const viewport = element.ownerDocument.defaultView!;
    // Scrolling rounds to device pixels; resizable panel bounds retain fractional CSS pixels.
    expect(bounds.top, 'content begins inside panel and viewport').to.be.at.least(
      Math.max(0, panel.top, tableFrame.top) - 1
    );
    expect(bounds.bottom, 'content ends inside panel and viewport').to.be.at.most(
      Math.min(panel.bottom, viewport.innerHeight, tableFrame.bottom) + 1
    );
    expect(bounds.left, 'content starts inside panel and viewport').to.be.at.least(
      Math.max(0, panel.left, tableFrame.left) - 1
    );
    expect(bounds.right, 'content finishes inside panel and viewport').to.be.at.most(
      Math.min(panel.right, viewport.innerWidth, tableFrame.right) + 1
    );
  };
  // The table frame owns row scrolling; compacted shell chrome need not overflow its host.
  cy.get(handle).focus().trigger('keydown', { key: 'End' }).trigger('keydown', { key: 'ArrowUp' });
  cy.get(host)
    .should('have.css', 'overflow-y', 'auto')
    .should(($host) => {
      const panel = $host[0];
      const row = $host.find('[data-slot="bottom-operational-data-value"]')[0];
      if (panel === undefined || row === undefined) {
        throw new Error('Expected the compact data-grid host and a data row.');
      }
      expect(panel.clientHeight, 'compact host can contain a data row').to.be.at.least(
        row.clientHeight
      );
    });
  cy.get(`${host} [data-slot="bottom-operational-data-table-frame"]`).should(($frame) => {
    const frame = $frame[0];
    if (frame === undefined) throw new Error('Expected the data-table frame.');
    expect(frame.clientHeight, 'header and at least one compact row remain usable').to.be.at.least(
      54
    );
    expect(getComputedStyle(frame).overflowY, 'the table frame owns row scrolling').to.equal(
      'auto'
    );
    if (posture === 'scrolls') {
      expect(frame.scrollHeight, 'bounded rows overflow the compact table frame').to.be.greaterThan(
        frame.clientHeight
      );
    } else {
      expect(frame.scrollHeight, 'a single row fits the compact table frame').to.be.at.most(
        frame.clientHeight + 1
      );
    }
  });
  cy.get(value).last().scrollIntoView().should('be.visible').should(fullyVisible);
  if (posture === 'scrolls') {
    cy.get(`${host} [data-slot="bottom-operational-data-table-frame"]`).should(($frame) => {
      expect($frame[0]!.scrollTop, 'the last row is reached through the frame').to.be.greaterThan(
        0
      );
    });
  }
  cy.get(value).first().scrollIntoView().should('be.visible').should(fullyVisible);
  cy.get(handle).focus().trigger('keydown', { key: 'Home' });
  cy.get(host).scrollTo('top', { ensureScrollable: false });
  cy.get(value).first().should('be.visible').should(fullyVisible);
  cy.get(`${grid} button[aria-label="Copy cell"]`).should('be.visible').should(fullyVisible);
  cy.get(grid).children().last().should(fullyVisible);
  cy.get(host).screenshot(screenshot, { scale: true });
  cy.get(handle).focus().trigger('keydown', { key: 'ArrowDown', shiftKey: true });
  cy.get(handle)
    .trigger('keydown', { key: 'ArrowUp' })
    .trigger('keydown', { key: 'ArrowUp' })
    .trigger('keydown', { key: 'ArrowUp' });
}

interface NodeDataActionScenario {
  emptyResults: boolean;
  sourceReads: number;
  transformReads: number;
  sampleRowCount: number;
}

function stubSourceSampleScenario(state: NodeDataActionScenario): void {
  stubE2eApi('GET', sourcePath, () => {
    state.sourceReads += 1;
    return {
      body: SourceDataSampleResponseSchema.parse({
        ...sample,
        columns: [...sample.columns, { name: 'unpublished', type: 'text', nullable: true }],
        rows: state.emptyResults
          ? []
          : createSampleRows(state.sourceReads === 1 ? 'Ada' : 'Grace', state.sampleRowCount, [
              'must stay hidden',
            ]),
        connectionId: 'local-postgres-proof',
        objectId: 'relation/dvt/raw/orders',
        provenance: {
          mode: 'live',
          sourceRefs: [
            {
              schemaVersion: 'connected-source-ref.v1',
              connectionRef: {
                schemaVersion: 'connection-ref.v1',
                connectionId: 'local-postgres-proof',
                provider: 'postgres',
              },
              sourceObjectId: 'relation/dvt/raw/orders',
            },
          ],
          queriedAt:
            state.sourceReads === 1 ? '2026-09-22T10:00:00.000Z' : '2026-09-22T11:00:00.000Z',
          limit: sample.limit,
          navigation: 'bounded-first-page',
        },
      }),
    };
  });
}

function stubTransformSampleScenario(state: NodeDataActionScenario): void {
  stubE2eApi('GET', transformPath, ({ url }) => {
    state.transformReads += 1;
    return {
      body: TransformDataSampleResponseSchema.parse({
        ...sample,
        provenance: {
          mode: 'live' as const,
          sourceRefs: [
            {
              schemaVersion: 'connected-source-ref.v1' as const,
              connectionRef: {
                schemaVersion: 'connection-ref.v1' as const,
                connectionId: 'local-postgres-proof',
                provider: 'postgres',
              },
              sourceObjectId: 'relation/dvt/public/orders',
            },
          ],
          queriedAt: asIsoUtcString(
            state.transformReads === 1 ? '2026-09-22T10:00:00.000Z' : '2026-09-22T11:00:00.000Z'
          ),
          limit: 20,
          navigation: 'bounded-first-page' as const,
        },
        rows: state.emptyResults
          ? []
          : createSampleRows(state.transformReads === 1 ? 'Ada' : 'Grace', state.sampleRowCount),
        canvasId: url.pathname.split('/')[4],
        transformNodeId: 'dvt-transform-1',
        draftRevision: 'revision-1',
        semanticPlanSha256: url.searchParams.get('semanticPlanSha256'),
        ...(url.searchParams.has('relationId')
          ? { relationId: url.searchParams.get('relationId') }
          : {}),
      }),
    };
  });
}

export function registerCanvasNodeDataActionsProof(): void {
  describe('Canvas explicit data action', () => {
    const state: NodeDataActionScenario = {
      emptyResults: false,
      sourceReads: 0,
      transformReads: 0,
      sampleRowCount: 1,
    };
    beforeEach(() => {
      state.emptyResults = false;
      state.sourceReads = 0;
      state.transformReads = 0;
      state.sampleRowCount = 1;
      cy.viewport(1920, 1080);
      stubShellBootstrapApis({
        scopes: ['workspace:graph-draft:view', 'workspace:graph-draft:save'],
      });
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
        canvasKind: 'transformation',
        authoringGenerated: true,
        terminalTransformPreview: true,
      });
      stubSourceSampleScenario(state);
      stubTransformSampleScenario(state);
      visitWithE2eWorkspaceSession('/canvas', {
        onBeforeLoad(window) {
          window.localStorage.setItem(
            'dvt-web-application-language',
            JSON.stringify({ state: { language: 'en' }, version: 0 })
          );
        },
      });
      waitForE2eApiCall('/workspace/graph/draft', 'GET');
      cy.get('.react-flow__node[data-id="dvt-transform-1"]').should('be.visible');
      cy.then(() =>
        expect(
          getE2eApiCalls('/workspace/graph/draft', 'PUT'),
          'opening the hydrated Canvas is read-only'
        ).to.have.length(0)
      );
    });

    for (const nodeId of ['source-1', 'dvt-transform-1', 'inner-read', 'inner-project']) {
      it(`reveals ${nodeId} Play on hover or keyboard focus when unselected without layout or data changes`, () => {
        if (nodeId.startsWith('inner-')) openWorkbenchModel('dvt-transform-1');
        const host = nodeId.startsWith('inner-')
          ? `li:has(> [data-slot="canvas-relational-tree-node"][data-operator="${nodeId.slice(6)}"])`
          : `.react-flow__node[data-id="${nodeId}"] [data-slot="canvas-node-shell"]`;
        const action = `${host} [data-slot="canvas-node-execute"]`;
        const outside = '[data-slot="canvas-workspace-tab"]';
        if (nodeId === 'inner-project') {
          hoverWorkbenchCard(outside);
          cy.get(host).should('have.attr', 'data-selected', 'true');
          cy.get(action).should('have.css', 'opacity', '1');
          cy.get('[data-slot="canvas-relational-tree-node"][data-operator="read"]').click();
          cy.get(host).should('have.attr', 'data-selected', 'false');
        }
        hoverWorkbenchCard(outside);
        cy.get(host).then(($host) => {
          const hostElement = $host[0];
          if (hostElement === undefined) throw new Error('Expected the node action host.');
          const bounds = hostElement.getBoundingClientRect().toJSON();
          const queries = getE2eApiCalls(/data-sample|preview|runs/).length;
          const saves = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
          cy.get(action)
            .should('have.css', 'opacity', '0')
            .and('have.css', 'pointer-events', 'none');
          cy.get(action).then(($action) => {
            hoverWorkbenchCard(host);
            cy.get(action).should('have.css', 'opacity', '1');
            hoverWorkbenchCard(action, -0.05);
            cy.get(action).should('have.css', 'opacity', '1');
            hoverWorkbenchCard(action);
            cy.get(action).should('have.css', 'pointer-events', 'auto');
            hoverWorkbenchCard(outside);
            cy.get(action).should('have.css', 'opacity', '0');
            cy.press(Cypress.Keyboard.Keys.TAB);
            cy.get(action).focus().should('have.css', 'opacity', '1').and('have.focus');
            cy.get(action).blur().should('have.css', 'opacity', '0');
            cy.get(action).should(($same) => expect($same[0]).to.equal($action[0]));
          });
          cy.get(host).should(($same) => {
            const same = $same[0];
            if (same === undefined) throw new Error('Expected the retained node action host.');
            expect(same.getBoundingClientRect().toJSON()).to.deep.equal(bounds);
          });
          cy.then(() => {
            expect(getE2eApiCalls(/data-sample|preview|runs/)).to.have.length(queries);
            expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(saves);
          });
        });
      });
    }

    it('keeps the selected pending operation visible and disabled without triggering a preview', () => {
      openWorkbenchModel('dvt-transform-1');
      workbenchOperation('inner_join').click();
      const host = '[data-pending-operation="true"]';
      const action = `${host} [data-slot="canvas-node-execute"]`;
      const outside = '[data-slot="canvas-workspace-tab"]';
      cy.get(`${host} [data-slot="canvas-relational-tree-node"]`).should('have.focus').blur();
      hoverWorkbenchCard(outside);
      cy.get(host).should('have.attr', 'data-selected', 'true');
      cy.get(action).should('be.disabled').and('have.css', 'opacity', '0.5');
      hoverWorkbenchCard(host);
      cy.get(action).should('be.disabled').and('have.css', 'opacity', '0.5');
      hoverWorkbenchCard(outside);
      cy.get(action).should('be.disabled').and('have.css', 'opacity', '0.5');
      cy.then(() => expect(getE2eApiCalls(/data-sample|preview|runs/)).to.have.length(0));
      // Complete the authoring gesture so the next test does not navigate past an unsaved draft.
      cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
      cy.get(host).should('not.exist');
    });

    for (const [nodeId, gesture] of [
      ['source-1', 'pointer'],
      ['dvt-transform-1', 'pointer'],
      ['source-1', 'keyboard'],
      ['dvt-transform-1', 'keyboard'],
    ]) {
      it(`loads ${nodeId} below only after Play with ${gesture}`, () => {
        const card = `.react-flow__node[data-id="${nodeId}"]`;
        const path = nodeId === 'source-1' ? sourcePath : transformPath;
        let saves = 0;
        cy.then(() => {
          saves = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
        });
        cy.get(card).find('[data-slot="graph-node-card-title"]').click();
        if (nodeId === 'source-1') {
          cy.get('[data-slot="canvas-node-workbench-tab-appearance"]').click();
        }
        cy.get(
          nodeId === 'source-1'
            ? '[data-slot="source-card-appearance-rows"]'
            : '[data-slot="canvas-card-metrics-switch"]'
        )
          .should('have.attr', 'aria-checked', 'false')
          .click();
        cy.get(card).find('[data-slot="graph-node-operational-rail"]').dblclick();
        cy.then(() => expect(getE2eApiCalls(path, 'GET')).to.have.length(0));
        if (gesture === 'pointer') hoverWorkbenchCard(card);
        else cy.press(Cypress.Keyboard.Keys.TAB);
        cy.get(card)
          .find('[data-slot="canvas-node-execute"]')
          .focus()
          .should('be.visible')
          .should('have.focus')
          .then(($button) =>
            gesture === 'pointer' ? cy.wrap($button).click() : cy.press(Cypress.Keyboard.Keys.SPACE)
          );
        waitForE2eApiCall(path, 'GET');
        cy.get(`[data-slot="bottom-operational-drawer-tab"][data-tab="data:${nodeId}"]`).should(
          'have.attr',
          'aria-selected',
          'true'
        );
        cy.get('[data-slot="bottom-operational-drawer-data"]')
          .should('contain.text', 'customer')
          .and('contain.text', 'Ada')
          .and('not.contain.text', 'unpublished')
          .and('not.contain.text', 'must stay hidden');
        cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
        cy.then(() => {
          expect(getE2eApiCalls(path, 'GET')).to.have.length(1);
          expect(getE2eApiCalls(path, 'GET')[0]!.url.searchParams.get('limit')).to.equal('20');
          if (nodeId === 'dvt-transform-1') {
            expect(
              getE2eApiCalls(path, 'GET')[0]!.url.searchParams.get('semanticPlanSha256')
            ).to.match(/^[a-f0-9]{64}$/);
          }
          expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(saves);
          expect(getE2eApiCalls('/plans/preview', 'POST')).to.have.length(0);
          expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
        });
        cy.get('[data-slot="live-preview-facts"]')
          .should('contain.text', 'LIVE')
          .and('contain.text', 'PostgreSQL')
          .and('contain.text', '20')
          .and('contain.text', 'No guaranteed row order');
        cy.get('#shell-operational-log').click();
        cy.get('#shell-operational-log').click();
        cy.get(`[data-slot="bottom-operational-drawer-tab"][data-tab="data:${nodeId}"]`).click();
        cy.then(() => expect(getE2eApiCalls(path, 'GET')).to.have.length(1));
        cy.get('[data-slot="data-sample-refresh"]')
          .focus()
          .then(($button) =>
            gesture === 'pointer' ? cy.wrap($button).click() : cy.press(Cypress.Keyboard.Keys.SPACE)
          );
        cy.get('[data-slot="bottom-operational-drawer-data"]')
          .should('contain.text', 'Grace')
          .and('not.contain.text', 'Ada')
          .and('not.contain.text', 'must stay hidden');
        cy.get('[data-slot="live-preview-facts"] time').should(
          'have.attr',
          'datetime',
          '2026-09-22T11:00:00.000Z'
        );
        cy.get('[data-slot="data-sample-refresh"]').should('have.focus');
        cy.then(() => expect(getE2eApiCalls(path, 'GET')).to.have.length(2));
      });
    }

    it('keeps a fitting one-row preview reachable at the minimum drawer size', () => {
      // Removing redundant chrome lets small samples fit; they must not need artificial overflow.
      cy.viewport(1200, 600);
      cy.get('.react-flow__controls-fitview').click();
      const source = '.react-flow__node[data-id="source-1"]';
      hoverWorkbenchCard(source);
      cy.get(source).find('[data-slot="canvas-node-execute"]').focus().click();
      waitForE2eApiCall(sourcePath, 'GET');
      proveResizableDataGrid(
        '[data-slot="bottom-operational-drawer-data"]',
        'compact-fitting-data-grid',
        'fits'
      );
      cy.then(() => expect(getE2eApiCalls(sourcePath, 'GET')).to.have.length(1));
    });

    it('keeps nested Source and Transform LIVE preview actions separate', () => {
      // A full bounded page proves actual scrolling independently of the amount of shell chrome.
      state.sampleRowCount = sample.limit;
      cy.viewport(1200, 600);
      cy.get('.react-flow__controls-fitview').click();
      openWorkbenchModel('dvt-transform-1');
      const source = '[data-slot="canvas-relational-tree-node"][data-operator="read"]';
      cy.get(source).click();
      cy.then(() => expect(getE2eApiCalls(sourcePath, 'GET')).to.have.length(0));
      hoverWorkbenchCard(source);
      cy.get(source).parent().find('[data-slot="canvas-node-execute"]').focus().click();
      waitForE2eApiCall(sourcePath, 'GET');
      cy.get('[data-slot="bottom-operational-drawer-data"]').should('contain.text', 'Ada');
      proveResizableDataGrid(
        '[data-slot="bottom-operational-drawer-data"]',
        'compact-source-data-grid',
        'scrolls'
      );
      cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
      cy.then(() => {
        const calls = getE2eApiCalls(sourcePath, 'GET');
        expect(calls).to.have.length(1);
        expect(calls[0]!.url.searchParams.get('objectId')).to.equal('relation/dvt/raw/orders');
        expect(calls[0]!.url.searchParams.get('limit')).to.equal('20');
        expect(getE2eApiCalls(transformPath, 'GET')).to.have.length(0);
        expect(getE2eApiCalls('/runs/start', 'POST')).to.have.length(0);
      });
      const operation = '[data-slot="canvas-relational-tree-node"][data-operator="project"]';
      hoverWorkbenchCard(operation);
      cy.get(operation).parent().find('[data-slot="canvas-node-execute"]').focus().click();
      waitForE2eApiCall(transformPath, 'GET');
      cy.get('[data-slot="canvas-model-data"] [data-slot="live-preview-facts"]')
        .should('contain.text', 'LIVE')
        .and('contain.text', 'PostgreSQL');
      cy.get('[data-slot="canvas-model-preview"]').focus();
      cy.press(Cypress.Keyboard.Keys.SPACE);
      cy.get('[data-slot="canvas-model-data"]').should('contain.text', 'Grace');
      cy.get('[data-slot="canvas-model-preview"]').should('have.focus');
      cy.then(() => expect(getE2eApiCalls(transformPath, 'GET')).to.have.length(2));
      const grid = '[data-slot="canvas-model-data"] [data-slot="bottom-operational-data-grid"]';
      cy.get(grid).should('have.attr', 'data-density', 'compact');
      cy.get(`${grid} [data-slot="bottom-operational-data-value"]`)
        .first()
        .should('have.css', 'font-size', '11px')
        .click();
      cy.get(`${grid} td[data-selected="true"]`).should('have.length', 1);
      cy.get(`${grid} button[aria-label="Copy cell"]`).should('be.enabled');
      cy.get(`${grid} button[aria-label="Comfortable rows"]`).click();
      cy.get(grid).should('have.attr', 'data-density', 'comfortable');
      cy.get(`${grid} button[aria-label="Compact rows"]`).click();
      cy.get(`${grid} button[aria-label="Wrap text"]`).click();
      cy.get(grid).should('have.attr', 'data-wrap', 'true');
      cy.get(`${grid} input[type="search"]`).type('absent');
      cy.get(grid).should('contain.text', 'No matching rows in this sample');
      cy.get(`${grid} button[aria-label="Copy cell"]`).should('be.disabled');
      cy.get(`${grid} input[type="search"]`).clear();
      cy.get(grid).should('contain.text', 'Grace');
      proveResizableDataGrid(
        '[data-slot="canvas-model-data"]',
        'compact-operation-data-grid',
        'scrolls'
      );
      cy.then(() => expect(getE2eApiCalls(transformPath, 'GET')).to.have.length(2));
    });

    for (const nodeId of ['source-1', 'dvt-transform-1']) {
      it(`retains typed headers and a summary for empty ${nodeId} results`, () => {
        const path = nodeId === 'source-1' ? sourcePath : transformPath;
        state.emptyResults = true;
        const card = `.react-flow__node[data-id="${nodeId}"]`;
        hoverWorkbenchCard(card);
        cy.get(card).find('[data-slot="canvas-node-execute"]').focus().should('be.enabled').click();
        waitForE2eApiCall(path, 'GET');
        cy.get('[data-slot="data-sample-summary"]')
          .should('contain.text', '0 rows')
          .and('contain.text', '1 column');
        const table = '[data-slot="bottom-operational-data-table"]';
        const customerHeader = `${table} [data-column-id="customer"]`;
        cy.get(customerHeader).closest('th').should('have.text', 'customer');
        cy.get(customerHeader).focus();
        cy.contains('[data-slot="tooltip-content"]', 'customer · Type: string').should(
          'be.visible'
        );
        cy.get(`${table} tbody tr`).should('not.exist');
        cy.get('[data-slot="bottom-operational-drawer-data"]').should(
          'contain.text',
          'returned no rows'
        );
      });
    }
  });
}
