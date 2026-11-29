/** Assemble Canvas field-lineage scenarios with one workspace and browser session setup. */
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';

import { projectWorkspaceGraphAuthoringDraftSemanticGraph } from '../../../src/app/services/workspace/workspaceGraphDraftProjection';
import {
  buildCanvasAuthoringDraft,
  projectCanonicalNodeToAuthoringNode,
} from '../../../src/app/views/canvas/canvasDraftAuthoring';
import type { createModelOutputDependencyFixture } from '../../../src/app/views/canvas/canvasModelOutputDependency.test-support';
import { normalizeProjectCanvasDraft } from '../../../src/app/views/canvas/canvasProjectCanvasLifecycle';
import { stubStatefulCanvasDraftAuthoring } from '../../support/canvasDraftAuthoring';
import {
  getE2eApiCalls,
  installE2eApiFetchStub,
  stubE2eJsonApi,
  waitForE2eApiCall,
} from '../../support/e2eApiStub';
import { revisitWorkbenchCanvas } from '../../support/relationalWorkbench/navigation';
import {
  E2E_PROJECT_WORKSPACE,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

function prepareColumnLineageWorkspace(): void {
  cy.viewport(1920, 1080);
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
}

function openLineageCanvas(language: string): void {
  visitWithE2eWorkspaceSession('/canvas', {
    onBeforeLoad(window) {
      window.localStorage.setItem(
        'dvt-web-application-language',
        JSON.stringify({ state: { language }, version: 0 })
      );
      window.localStorage.setItem(
        'dvt-web-canvas-interaction',
        JSON.stringify({
          state: {
            impactOverlayEnabled: false,
            columnLevelLineageEnabled: true,
            canvasLayouts: {},
          },
          version: 0,
        })
      );
    },
  });
  waitForE2eApiCall('/workspace/graph/draft', 'GET');
}

export function node(id: string): Cypress.Chainable<JQuery<HTMLElement>> {
  return cy.get(`.react-flow__node[data-id="${id}"]`);
}
export function expand(id: string): void {
  node(id)
    .find('button[aria-expanded]')
    .contains(/Columns|Columnas/)
    .click();
}
export function showAll(id: string): void {
  node(id).contains('button', 'Show remaining columns').click();
}
export function visitInputs({
  disconnected = false,
  secondProducer = false,
  language = 'en',
  sourceInspectorOrdering = false,
}: Readonly<{
  disconnected?: boolean;
  secondProducer?: boolean;
  language?: string;
  sourceInspectorOrdering?: boolean;
}> = {}): void {
  prepareColumnLineageWorkspace();
  const draft = stubStatefulCanvasDraftAuthoring({
    canvasKind: 'transformation',
    columnMapping: true,
    columnMappingDisconnected: disconnected,
    columnMappingSecondSource: secondProducer,
    sourceInspectorOrdering,
  });
  const { canonicalNodes } = projectWorkspaceGraphAuthoringDraftSemanticGraph(draft);
  // Normalize the captured GET seed without manufacturing a persistence command.
  Object.assign(
    draft,
    normalizeProjectCanvasDraft({
      ...draft,
      nodes: canonicalNodes.map(projectCanonicalNodeToAuthoringNode),
    })
  );
  openLineageCanvas(language);
  node('source-orders').should('be.visible');
}

export function visitCanonicalModels(
  graph: Awaited<ReturnType<typeof createModelOutputDependencyFixture>>
): WorkspaceGraphAuthoringDraft {
  prepareColumnLineageWorkspace();
  const saved = stubStatefulCanvasDraftAuthoring({ emptyCanvas: true });
  Object.assign(
    saved,
    normalizeProjectCanvasDraft(
      buildCanvasAuthoringDraft({
        canvas: saved.canvas,
        nodeIds: graph.nodes.map((entry) => entry.id),
        nodePositions: {
          [graph.source.id]: { x: 60, y: 60 },
          [graph.right.id]: { x: 60, y: 340 },
          [graph.producer.id]: { x: 400, y: 60 },
          [graph.consumer.id]: { x: 820, y: 60 },
        },
        visibleEdges: graph.edges,
        canonicalNodes: graph.nodes,
        canonicalEdges: graph.edges,
      })
    )
  );
  openLineageCanvas('en');
  return saved;
}

export function submittedLineageDraft(): WorkspaceGraphAuthoringDraft {
  const body = getE2eApiCalls('/workspace/graph/draft', 'PUT').at(-1)?.body as
    { draft: WorkspaceGraphAuthoringDraft } | undefined;
  expect(body, 'Canvas submitted a draft').to.exist;
  return body!.draft;
}

export function reloadLineageCanvas(): void {
  cy.on('window:before:load', installE2eApiFetchStub);
  revisitWorkbenchCanvas(() => {
    cy.reload();
  });
}
