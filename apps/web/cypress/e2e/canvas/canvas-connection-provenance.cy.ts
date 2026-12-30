/** Proves common/conflicting fan-in through the actual inspector and authoring consumers. */
import { ConnectedSourceRefSchema } from '@dvt/contracts';

import { buildProtectedDraftRecord } from '../../../src/app/services/workspace/workspaceGraphDraftAuthoring.test.fixtures';
import { buildDraftReadOkResponse } from '../../../src/app/services/workspace/workspaceGraphDraftProtocol.test.fixtures';
import { buildCanvasAuthoringDraft } from '../../support/canvasDrafts/buildCanvasAuthoringDraft';
import { buildScenarioDraft } from '../../support/canvasDrafts/scenario';
import { registerInspectorNavigation } from '../../support/canvasInspectorNavigation';
import { revealCanvasSourceCard } from '../../support/canvasNodeInteraction';
import {
  getE2eApiCalls,
  stubE2eApi,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import { stubSourceCatalogue } from '../../support/firstModelSourceImport';
import {
  E2E_PROJECT_WORKSPACE,
  E2E_WORKSPACE_SESSION,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

function openPhysicalSource(allowed: boolean, drift = false): string {
  cy.viewport(1440, 900);
  const scopes = ['workspace:graph-draft:view', 'workspace:graph-draft:save'];
  if (allowed) scopes.push('workspace:source-import:rebind');
  stubShellBootstrapApis({ scopes });
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE],
  });
  stubE2eJsonApi('GET', '/capabilities', {
    apiVersion: '1.0.0',
    minFrontendVersion: '0.0.1',
    plugins: { dvt: { available: true } },
  });
  const target = stubSourceCatalogue(drift ? 9 : undefined);
  const next = ConnectedSourceRefSchema.parse(target.metadata?.connectedSourceRef);
  const old = { ...next, connectionRef: { ...next.connectionRef, connectionId: 'warehouse-old' } };
  const endpoint = `/workspace/sources/${target.id}/binding`;
  const { canvas } = buildCanvasAuthoringDraft({ emptyCanvas: true });
  let revision = 'rev-1';
  stubE2eApi('GET', '/workspace/graph/draft', () => {
    const connectedSourceRef = revision === 'rev-1' ? old : next;
    const source = {
      ...target,
      path: 'models/sources/ventas.yml',
      metadata: { ...target.metadata, sourceName: 'ventas', connectedSourceRef },
    };
    const draft = buildScenarioDraft({
      canvas,
      nodes: [source],
      nodePositions: { [source.id]: { x: 140, y: 150 } },
      edges: [],
    });
    const record = buildProtectedDraftRecord(E2E_WORKSPACE_SESSION, { draft, revision });
    return { body: buildDraftReadOkResponse(E2E_WORKSPACE_SESSION, { record }) };
  });
  stubE2eApi('PATCH', endpoint, () => {
    const first = revision === 'rev-1';
    revision = 'rev-2';
    const receipt = {
      schemaVersion: 'source-rebind-result.v1',
      nodeId: target.id,
      draftRevision: revision,
      connectedSourceRef: next,
    };
    return first ? { statusCode: 503, body: {} } : { body: receipt };
  });
  visitWithE2eWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language: 'en' }, version: 0 })
      );
    },
  });
  cy.get(`.react-flow__node[data-id="${target.id}"] [data-slot="canvas-node-menu-trigger"]`)
    .focus()
    .click();
  return endpoint;
}

describe('Imported source binding', () => {
  it('does not infer rebind from graph save', () => {
    const path = openPhysicalSource(false);
    cy.get('[data-slot="canvas-node-context-menu"]')
      .should('be.visible')
      .and('not.contain.text', 'Change physical source');
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get('[data-slot="canvas-node-menu-trigger"]').should('be.focused');
    cy.then(() => expect(getE2eApiCalls(path, 'PATCH')).to.have.length(0));
  });
  it('explains an incompatible nine-column target before allowing any write', () => {
    const path = openPhysicalSource(true, true);
    cy.contains('[role="menuitem"]', 'Change physical source').click();
    const select = '[data-slot="source-rebind"] select';
    cy.get(select).eq(0).select('Postgres QA');
    cy.get(select).eq(1).select('dvt_demo.demo_sales_stage');
    cy.get(select).eq(2).select('staged_sales_lines');
    cy.get('[data-slot="source-rebind"]')
      .should('contain.text', '18 → 9')
      .and('contain.text', 'net_cents');
    cy.contains('button', 'Confirm change').should('be.disabled');
    cy.contains('button', 'Cancel').click();
    cy.then(() => expect(getE2eApiCalls(path, 'PATCH')).to.have.length(0));
  });
  it('cancels without writing and recovers one accepted source change with the original key', () => {
    const path = openPhysicalSource(true);
    cy.contains('[role="menuitem"]', 'Change physical source').click();
    cy.contains('button', 'Confirm change').should('be.disabled');
    cy.contains('button', 'Cancel').click();
    cy.then(() => expect(getE2eApiCalls(path, 'PATCH')).to.have.length(0));
    cy.get('[data-slot="canvas-node-shell"]').rightclick();
    cy.contains('[role="menuitem"]', 'Change physical source').click();
    const select = '[data-slot="source-rebind"] select';
    cy.get(select).eq(0).select('Postgres QA');
    cy.get(select).eq(1).select('dvt_demo.demo_sales_stage');
    cy.get(select).eq(2).select('staged_sales_lines');
    cy.contains('button', 'Confirm change').click();
    cy.contains('button', 'Recover attempt').click();
    cy.get('[data-slot="source-rebind"]').should('not.exist');
    cy.wrap(null).should(() => {
      const calls = getE2eApiCalls(path, 'PATCH');
      expect(calls).to.have.length(2);
      expect(calls[0]!.body).to.deep.equal(calls[1]!.body);
      expect(calls[0]!.headers['if-match']).to.equal('"rev-1"');
      expect(getE2eApiCalls('/workspace/graph/draft', 'GET').length).to.be.greaterThan(1);
    });
  });
});

function openProperties(id: string): void {
  cy.get(`.react-flow__node[data-id="${id}"] [data-slot="canvas-node-shell"]`).rightclick();
  cy.contains('[data-slot="canvas-node-context-menu-item"]', 'Properties').click();
  cy.get('[data-slot="canvas-node-workbench-panel"]').should('be.visible');
}

describe('Canvas fan-in connection provenance', () => {
  registerInspectorNavigation();
  for (const conflicting of [false, true]) {
    for (const reversed of [false, true]) {
      it(`shows only proven common authority (conflict ${conflicting}, reversed ${reversed})`, () => {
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
        const base = buildCanvasAuthoringDraft({ substraitInnerJoin: true });
        const firstSource = base.nodes.find((node) => node.id === 'source-customers')!;
        const connection = ConnectedSourceRefSchema.parse(
          firstSource.metadata?.connectedSourceRef
        ).connectionRef;
        const sink = {
          id: 'sink-proof',
          name: 'Sink proof',
          pluginId: 'dvt',
          kind: 'dvt:sink',
          role: 'output' as const,
          status: 'idle' as const,
          tags: [],
          metadata: {
            config: {
              schema: 'analytics',
              table: 'result',
              materialization: 'table',
              writeMode: 'replace',
            },
          },
        };
        const nodes = base.nodes.map((node) => {
          if (!conflicting || node.id !== 'source-orders') return node;
          const sourceRef = ConnectedSourceRefSchema.parse(node.metadata?.connectedSourceRef);
          return {
            ...node,
            metadata: {
              ...node.metadata,
              connectedSourceRef: {
                ...sourceRef,
                connectionRef: { ...connection, connectionId: 'other-warehouse' },
              },
            },
          };
        });
        nodes.push(sink);
        const edges = [
          ...base.edges,
          {
            id: 'join-sink',
            sourceId: 'join-transform',
            targetId: sink.id,
            relation: 'lineage' as const,
          },
        ];
        const draft = {
          ...base,
          nodes: reversed ? [...nodes].reverse() : nodes,
          edges: reversed ? [...edges].reverse() : edges,
          nodeIds: [...base.nodeIds, sink.id],
          nodePositions: { ...base.nodePositions, [sink.id]: { x: 1000, y: 160 } },
        };
        stubE2eJsonApi(
          'GET',
          '/workspace/graph/draft',
          buildDraftReadOkResponse(E2E_WORKSPACE_SESSION, {
            record: buildProtectedDraftRecord(E2E_WORKSPACE_SESSION, { draft }),
          })
        );
        visitWithE2eWorkspaceSession('/canvas', {
          onBeforeLoad(window) {
            window.localStorage.setItem(
              'dvt-web-application-language',
              JSON.stringify({ state: { language: 'en' }, version: 0 })
            );
          },
        });
        waitForE2eApiCall('/workspace/graph/draft', 'GET');
        openProperties('join-transform');
        cy.get('select[name="dvt-transform-result-connection"]')
          .should('have.value', '')
          .and(conflicting ? 'be.disabled' : 'be.enabled');
        cy.get('select[name="dvt-transform-result-connection"] option').should(
          'have.length',
          conflicting ? 1 : 2
        );
        cy.get('[data-slot="canvas-node-workbench-tab-inputs-outputs"]').click();
        for (const name of [
          firstSource.name,
          base.nodes.find((node) => node.id === 'source-orders')!.name,
        ]) {
          cy.contains('[data-slot="node-property-relationship-record"]', name).should(
            conflicting ? 'not.contain.text' : 'contain.text',
            `postgres · ${connection.connectionId}`
          );
        }
        cy.get('[data-slot="canvas-node-workbench-close"]').click();
        openProperties(sink.id);
        cy.get('[data-slot="canvas-node-workbench-tab-sink"]').click();
        cy.get('select[name="dvt-sink-connection"]')
          .should('have.value', '')
          .and(conflicting ? 'be.disabled' : 'be.enabled');
        cy.get<HTMLOptionElement>('select[name="dvt-sink-connection"] option').should(
          ($options) => {
            expect([...$options].map((option) => option.value)).to.deep.equal(
              conflicting ? [''] : ['', connection.connectionId]
            );
          }
        );
        if (!conflicting && !reversed) {
          cy.get('[data-slot="canvas-node-workbench-close"]').click();
          revealCanvasSourceCard(firstSource.id);
          openProperties('join-transform');
          cy.get('[data-slot="canvas-node-workbench-tab-inputs-outputs"]').click();
          cy.contains('[data-slot="node-property-relationship-record"]', firstSource.name)
            .find('button')
            .click();
          const target = `.react-flow__node[data-id="${firstSource.id}"]`;
          cy.get(target).should('not.have.class', 'selected');
          cy.contains('[data-slot="node-property-relationship-record"]', firstSource.name)
            .find('button')
            .dblclick();
          cy.get(target)
            .should('have.class', 'selected')
            .and(($node) => {
              // Only the graph is pannable. The Flow plan bar is outside the camera.
              const viewport = $node[0]!.closest('.react-flow')!;
              const view = viewport.getBoundingClientRect();
              const node = $node[0]!.getBoundingClientRect();
              const dx = node.left + node.width / 2 - view.left - view.width / 2;
              const dy = node.top + node.height / 2 - view.top - view.height / 2;
              expect(Math.hypot(dx, dy), 'distance from viewport center').to.be.lessThan(18);
            });
        }
        cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
      });
    }
  }
});
