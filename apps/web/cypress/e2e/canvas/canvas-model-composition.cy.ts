/** Prove independent producer composition, cancellation and durable reload through the real UI. */
import {
  DvtTransformAuthoringAuthorityV1Schema,
  DvtRelationalAuthoringDraftV1Schema,
  WorkspaceGraphDraftReadResponseSchema,
  WorkspaceGraphDraftSaveRequestSchema,
} from '@dvt/contracts';

import { buildProtectedDraftRecord } from '../../../src/app/services/workspace/workspaceGraphDraftAuthoring.test.fixtures';
import { projectWorkspaceGraphAuthoringDraftSemanticGraph } from '../../../src/app/services/workspace/workspaceGraphDraftProjection';
import { buildDraftReadOkResponse } from '../../../src/app/services/workspace/workspaceGraphDraftProtocol.test.fixtures';
import { projectCanonicalNodeToAuthoringNode } from '../../../src/app/views/canvas/canvasDraftAuthoring';
import { buildProtectedDvtPreviewProjection } from '../../../src/app/views/canvas/canvasDvtPreviewProjection';
import { normalizeProjectCanvasDraft } from '../../../src/app/views/canvas/canvasProjectCanvasLifecycle';
import { canvasModelWorkspaceTabIds } from '../../../src/app/views/canvas/canvasWorkspaceTabs';
import { stubCanvasDraftSave } from '../../support/canvasDraftAuthoring';
import { buildCanvasAuthoringDraft } from '../../support/canvasDrafts/buildCanvasAuthoringDraft';
import { connectCanvasNodes } from '../../support/canvasGraphAuthoring';
import {
  assertSavedDbtComposition,
  assertSavedDbtConnection,
  stubDbtComposition,
  stubDiscoveredDbtComposition,
  captureDiscoveredDbtComposition,
  type DbtCompositionSeed,
} from '../../support/dbtModelComposition';
import { getE2eApiCalls, stubE2eApi, stubE2eJsonApi } from '../../support/e2eApiStub';
import { pressNativeKey } from '../../support/nativeKeyboard';
import { readWorkbenchCardPosition } from '../../support/relationalWorkbench/geometry';
import {
  dragWorkbenchSource,
  openWorkbenchModel,
  revisitWorkbenchCanvas,
  visitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';
import { openExplorerPanel } from '../../support/workbenchExplorer';
import {
  E2E_PROJECT_WORKSPACE,
  E2E_WORKSPACE_SESSION,
  stubShellBootstrapApis,
  visitWithE2eWorkspaceSession,
} from '../../support/workspaceSession';

const receiver = 'join-transform';
const canvasTab = '[data-slot="canvas-workspace-tab"]';
const row = (id: string): string => `[data-slot="comparison-explorer"] [data-element-id="${id}"]`;
const pending = '[data-slot="canvas-model-editor"]:visible [data-pending="true"]';

function openModel(id = receiver): void {
  cy.get(canvasTab).click();
  openExplorerPanel('resources');
  cy.get(row(id)).click();
  cy.get('[data-slot="shell-model-semantic-command"]').click();
  cy.get(`[id="${canvasModelWorkspaceTabIds(id).tabId}"]`).should(
    'have.attr',
    'aria-selected',
    'true'
  );
}

function dragProjectInput(id: string, panel: 'connections' | 'resources' = 'resources'): void {
  const target = `[id="${canvasModelWorkspaceTabIds(receiver).tabId}"]`;
  cy.get(canvasTab).click();
  openExplorerPanel(panel);
  cy.window().then((window) => {
    const transfer = new window.DataTransfer();
    cy.get(row(id))
      .should('have.attr', 'draggable', 'true')
      .trigger('dragstart', { dataTransfer: transfer });
    cy.get(target)
      .should('have.attr', 'aria-selected', 'false')
      .trigger('dragover', { dataTransfer: transfer });
    cy.get(target).should('have.attr', 'aria-selected', 'true');
    cy.get(
      '[data-slot="canvas-model-composition-target"]:visible [data-slot="canvas-relational-tree-surface"]'
    )
      .trigger('dragover', { dataTransfer: transfer })
      .trigger('drop', { dataTransfer: transfer });
  });
}

function assertIndependentModelCopy({
  originalIds,
  originalDocument,
}: Readonly<{
  originalIds: ReadonlySet<string>;
  originalDocument: ReturnType<
    typeof DvtTransformAuthoringAuthorityV1Schema.parse
  >['semanticDocument'];
}>): string {
  const calls = getE2eApiCalls('/workspace/graph/draft', 'PUT');
  expect(calls, 'one complete composition save').to.have.length(1);
  const saved = WorkspaceGraphDraftSaveRequestSchema.parse(calls[0]!.body).draft;
  const copies = saved.nodes.filter((node) => !originalIds.has(node.id));
  expect(copies, 'the canceled copy was never published').to.have.length(1);
  const copy = copies[0]!;
  expect(saved.nodeIds, 'copy is an admitted producer, not a hidden definition').to.include(
    copy.id
  );
  expect(copy.definitionId).to.be.undefined;
  expect(copy.path).to.be.undefined;
  expect(copy.metadata?.resultTarget).to.be.undefined;
  const copied = DvtTransformAuthoringAuthorityV1Schema.parse(
    copy.metadata?.transformAuthoring
  ).semanticDocument;
  expect(copied.semanticPlan).to.deep.equal(originalDocument.semanticPlan);
  expect(
    copied.sidecar.relations.every(
      (binding) =>
        !originalDocument.sidecar.relations.some(
          (before) => before.relationId === binding.relationId
        )
    )
  ).to.equal(true);
  expect(
    saved.edges.some((edge) => edge.sourceId === copy.id && edge.targetId === receiver)
  ).to.equal(true);
  expect(
    saved.nodes.find((node) => node.id === receiver)?.metadata?.relationalAuthoringDraft
  ).to.have.property('sources');
  return copy.id;
}

function assertPhysicalInputCatalogue(sourceId: string): void {
  cy.get('[data-slot="canvas-model-editor"]').should('be.visible');
  cy.get('[data-slot="comparison-explorer"]:visible').within(() => {
    // The active model is a navigation target, never a second draggable input.
    cy.get('[data-slot="canvas-explorer-models"]')
      .should('have.length', 1)
      .within(() => {
        cy.get(`[data-element-id="${receiver}"]`).should('have.attr', 'aria-pressed', 'true');
        cy.get('[draggable="true"]').should('not.exist');
      });
    cy.get('[data-slot="canvas-model-inputs"]').should('not.exist');
  });
  cy.get('[data-slot="canvas-model-inspector-dock"]').within(() => {
    cy.get('[data-slot="canvas-model-inputs"]').within(() => {
      cy.get('[data-slot="canvas-explorer-models"]').should('not.exist');
      cy.get(`[data-slot="canvas-relational-tree-source"][data-node-id="${sourceId}"]`)
        .should('have.length', 1)
        .and('have.attr', 'draggable', 'true');
    });
  });
}

function assertSavedPhysicalOccurrences(
  initial: ReturnType<typeof stubWorkbenchScenario>,
  source: ReturnType<typeof stubWorkbenchScenario>['nodes'][number]
): Readonly<{
  ids: string[];
  aliases: string[];
  writesBeforeReload: number;
  ledgerFingerprint: string;
}> {
  const calls = getE2eApiCalls('/workspace/graph/draft', 'PUT');
  expect(calls, 'one actual protected composition save').to.have.length(1);
  const saved = WorkspaceGraphDraftSaveRequestSchema.parse(calls[0]!.body).draft;
  expect(
    saved.nodes.map((node) => node.id).sort(),
    'no working definition was copied'
  ).to.deep.equal(initial.nodes.map((node) => node.id).sort());
  expect(
    saved.nodes.find((node) => node.id === source.id),
    'original Source unchanged'
  ).to.deep.equal(source);
  expect(saved.edges, 'the same single physical dependency').to.deep.equal(initial.edges);
  const target = saved.nodes.find((node) => node.id === receiver)!;
  const draft = DvtRelationalAuthoringDraftV1Schema.parse(
    target.metadata?.relationalAuthoringDraft
  );
  const sources = draft.sources.filter((read) => read.sourceNodeId === source.id);
  expect(sources, 'two independent local Reads').to.have.length(2);
  const ids = sources.map((read) => read.relationId);
  const aliases = sources.map((read) => read.displayName);
  expect(new Set(ids).size).to.equal(2);
  expect(new Set(aliases).size).to.equal(2);
  const before = DvtTransformAuthoringAuthorityV1Schema.parse(
    initial.nodes.find((node) => node.id === receiver)!.metadata?.transformAuthoring
  ).semanticDocument;
  expect(
    ids.every((id) => !before.sidecar.relations.some((read) => read.relationId === id))
  ).to.equal(true);
  return {
    ids,
    aliases,
    writesBeforeReload: calls.length,
    ledgerFingerprint: JSON.stringify(calls),
  };
}

function pendingReadPositions(
  reads: JQuery<HTMLElement>
): Record<string, { x: number; y: number }> {
  return Object.fromEntries(
    [...reads].map((read) => [
      read.getAttribute('data-relation-id')!,
      readWorkbenchCardPosition(read),
    ])
  );
}

function assertSavedUnfinishedComposition(
  request: unknown,
  sourceId: string,
  expectedIds: readonly string[]
): void {
  const { draft } = WorkspaceGraphDraftSaveRequestSchema.parse(request);
  const metadata = draft.nodes.find((node) => node.id === receiver)?.metadata;
  const pendingDraft = DvtRelationalAuthoringDraftV1Schema.parse(
    metadata?.relationalAuthoringDraft
  );
  expect(pendingDraft.outputRelationId).to.be.null;
  expect(pendingDraft.sources.map((source) => source.relationId)).to.have.members(expectedIds);
  expect(
    DvtTransformAuthoringAuthorityV1Schema.safeParse(metadata?.transformAuthoring).success
  ).to.equal(true);
  const producerIds = [...new Set(pendingDraft.sources.map((source) => source.sourceNodeId))];
  expect(producerIds, 'one dependency shared by the two Reads').to.have.length(1);
  expect(draft.nodeIds).not.to.include(sourceId);
  expect(
    draft.edges.filter((edge) => edge.sourceId === producerIds[0] && edge.targetId === receiver)
  ).to.have.length(1);
  const graph = projectWorkspaceGraphAuthoringDraftSemanticGraph(draft);
  expect(
    buildProtectedDvtPreviewProjection({
      canvasId: draft.activeCanvasId ?? draft.canvas.id ?? null,
      canonicalNodes: graph.canonicalNodes,
      canonicalEdges: graph.canonicalEdges,
      workspaceNodeIds: draft.nodeIds,
      selectionIntent: { mode: 'explicit', nodeIds: [receiver] },
    }).ok,
    'the retained document cannot be used to execute the unfinished model'
  ).to.equal(false);
}

function stubUnplacedSource(): ReturnType<typeof buildCanvasAuthoringDraft>['nodes'][number] {
  const initial = buildCanvasAuthoringDraft({ substraitNInputJoin: true });
  const source = {
    ...initial.nodes.find((node) => node.id === 'source-shipments')!,
    name: 'sales_calendar',
    path: 'models/sources/src_demo_sales_stage.yml',
  };
  const context = {
    ...initial,
    nodes: initial.nodes.map((node) => (node.id === source.id ? source : node)),
    nodeIds: initial.nodeIds.filter((id) => id !== source.id),
    nodePositions: Object.fromEntries(
      Object.entries(initial.nodePositions).filter(([id]) => id !== source.id)
    ),
    edges: initial.edges.filter(
      (edge) => edge.sourceId !== source.id || edge.targetId !== receiver
    ),
  };
  const { canonicalNodes } = projectWorkspaceGraphAuthoringDraftSemanticGraph(context);
  const draft = normalizeProjectCanvasDraft({
    ...context,
    nodes: canonicalNodes.map(projectCanonicalNodeToAuthoringNode),
  });
  const response = WorkspaceGraphDraftReadResponseSchema.parse(
    buildDraftReadOkResponse(E2E_WORKSPACE_SESSION, {
      record: buildProtectedDraftRecord(E2E_WORKSPACE_SESSION, {
        draft,
        revision: 'rev-e2e-graph-ready',
      }),
    })
  );
  stubShellBootstrapApis({
    capabilities: {
      body: {
        apiVersion: '1.0.0',
        minFrontendVersion: '0.0.1',
        plugins: { dvt: { available: true } },
      },
    },
  });
  stubE2eJsonApi('GET', '/workspace/context', {
    defaultWorkspace: E2E_PROJECT_WORKSPACE,
    availableWorkspaces: [E2E_PROJECT_WORKSPACE],
  });
  stubE2eApi('GET', '/workspace/graph/draft', () => {
    const write = getE2eApiCalls('/workspace/graph/draft', 'PUT').at(-1);
    if (write == null) return { body: response };
    const { draft: saved } = WorkspaceGraphDraftSaveRequestSchema.parse(write.body);
    return {
      body: buildDraftReadOkResponse(E2E_WORKSPACE_SESSION, {
        record: buildProtectedDraftRecord(E2E_WORKSPACE_SESSION, {
          draft: saved,
          revision: 'rev-e2e-graph-ready-2',
        }),
      }),
    };
  });
  stubCanvasDraftSave();
  return source;
}

describe('Model composition inside the selected Model', () => {
  it('saves and reopens an observed dbt dependency connected by the project Canvas ports', () => {
    const placement = { id: 'dbt-clientes-placement', name: 'Clientes Dbt' };
    const seed = stubDbtComposition(placement);
    cy.viewport(1440, 900);
    visitWorkbenchCanvas();
    cy.then(() =>
      expect(getE2eApiCalls('/workspace/dbt/analysis/selected-model', 'GET')).to.have.length(0)
    );
    connectCanvasNodes(placement.name, 'Customer Orders');
    cy.wrap(null).should(() => {
      expect(getE2eApiCalls('/workspace/dbt/analysis/selected-model', 'GET')).to.have.length(1);
      assertSavedDbtConnection(seed, placement.id);
    });
    revisitWorkbenchCanvas(() => visitWorkbenchCanvas());
    cy.get(`.react-flow__edge[data-id="draft_edge_${placement.id}_${receiver}"]`).should('exist');
  });

  it('registers a file-only published model on one Apply and reopens the same linked input', () => {
    // Measure one fresh catalogue window regardless of the host's scheduling speed.
    cy.clock(Date.now(), ['Date']);
    const seed = stubDiscoveredDbtComposition();
    let saved: DbtCompositionSeed;
    let instanceId = '';
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    openModel();
    cy.wrap(null).should(() => {
      expect(getE2eApiCalls('/workspace/files', 'GET'), 'file discovery').not.to.be.empty;
      expect(getE2eApiCalls('/workspace/files/dbt_project.yml', 'GET'), 'configuration binding').not
        .to.be.empty;
    });
    cy.wrap(null).should(() =>
      expect(
        getE2eApiCalls('/workspace/dbt/graph', 'GET'),
        'one catalogue acquisition'
      ).to.have.length(1)
    );
    dragProjectInput(seed.definitionId);
    cy.get(pending).should('have.length', 1);
    cy.get('[data-slot="canvas-relational-tree-cancel"]:visible').click();
    cy.get(pending).should('not.exist');
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
    cy.then(() => expect(getE2eApiCalls('/workspace/dbt/graph', 'GET')).to.have.length(1));
    dragProjectInput(seed.definitionId);
    cy.then(() =>
      expect(
        getE2eApiCalls('/workspace/dbt/graph', 'GET'),
        'catalogue before Apply'
      ).to.have.length(1)
    );
    cy.get('[data-slot="canvas-relational-tree-apply"]:visible').click();
    cy.wrap(null).should(() => {
      saved = captureDiscoveredDbtComposition(seed);
      instanceId = assertSavedDbtComposition(saved);
    });
    cy.then(() =>
      expect(
        getE2eApiCalls('/workspace/dbt/graph', 'GET'),
        'one pre-Apply revalidation'
      ).to.have.length(2)
    );
    cy.clock().then((clock) => {
      clock.restore();
    });
    revisitWorkbenchCanvas(() => visitWorkbenchCanvas());
    openModel();
    cy.get(pending).should('have.length', 1).and('contain.text', 'clientes');
    cy.get('[data-slot="canvas-model-main-tab"][aria-selected="true"]').should(
      'have.text',
      seed.receiverName
    );
    cy.then(() => expect(assertSavedDbtComposition(saved)).to.equal(instanceId));
  });

  it('links clientes as a dbt input and reopens the same file definition after one Apply', () => {
    const seed = stubDbtComposition();
    let instanceId = '';
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    openModel();
    dragProjectInput(seed.definitionId);
    cy.get(pending).should('have.length', 1).and('contain.text', 'clientes');
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
    cy.get('[data-slot="canvas-relational-tree-cancel"]:visible').click();
    cy.get(pending).should('not.exist');
    dragProjectInput(seed.definitionId);
    cy.get(pending).should('have.length', 1);
    cy.get('[data-slot="canvas-relational-tree-apply"]:visible').click();
    cy.wrap(null).should(() => {
      instanceId = assertSavedDbtComposition(seed);
    });
    revisitWorkbenchCanvas(() => visitWorkbenchCanvas());
    openModel();
    cy.get('[data-slot="canvas-model-main-tab"][aria-selected="true"]').should(
      'have.text',
      seed.receiverName
    );
    cy.get(pending).should('have.length', 1).and('contain.text', 'clientes');
    cy.then(() => expect(assertSavedDbtComposition(seed)).to.equal(instanceId));
  });

  it('cancels privately, then applies an independent Model copy and reopens its own semantics', () => {
    const initial = stubWorkbenchScenario('saved-join');
    const original = initial.nodes.find((node) => node.id === receiver)!;
    const originalDocument = DvtTransformAuthoringAuthorityV1Schema.parse(
      original.metadata?.transformAuthoring
    ).semanticDocument;
    const originalIds = new Set(initial.nodes.map((node) => node.id));
    let copyId = '';
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    openWorkbenchModel();
    cy.get(canvasTab).click();
    cy.get(row(receiver)).should('be.visible').focus();
    pressNativeKey('Enter');
    cy.get(pending).should('not.exist');
    dragProjectInput(receiver);
    cy.get(pending).should('have.length', 1);
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
    cy.get('[data-slot="canvas-relational-tree-cancel"]:visible').click();
    cy.get(pending).should('not.exist');
    dragProjectInput(receiver);
    cy.get(pending).should('have.length', 1);
    cy.screenshot('model-composition-private', { capture: 'viewport' });
    cy.get('[data-slot="canvas-relational-tree-apply"]:visible').click();
    cy.wrap(null).should(() => {
      copyId = assertIndependentModelCopy({ originalIds, originalDocument });
    });
    cy.get('[data-slot="canvas-model-editor"]:visible').should('contain.text', original.name);
    // A fresh page must reinstall the controlled transport, rather than falling through to the live API.
    revisitWorkbenchCanvas(() =>
      visitWithE2eWorkspaceSession('/canvas', {
        onBeforeLoad(window) {
          window.localStorage.setItem(
            'dvt-web-application-language',
            JSON.stringify({ state: { language: 'en' }, version: 0 })
          );
        },
      })
    );
    cy.get('#app-loading-screen', { timeout: 20_000 }).should('not.exist');
    cy.then(() => openModel(copyId));
    cy.get('[data-slot="canvas-model-editor"]:visible [data-operator="join"]').should('exist');
    cy.get('[data-slot="canvas-model-editor"]:visible [data-operator="read"]').should(
      'have.length',
      2
    );
    openModel(receiver);
    const editor = '[data-slot="canvas-model-editor"]:visible';
    const pendingRead = '[data-pending="true"]';
    cy.get(editor).then(($editor) => {
      const before = $editor.find(pendingRead).length;
      dragProjectInput(copyId);
      cy.get(pending).should('have.length', before + 1);
      cy.get('[data-slot="canvas-model-main-tab"][aria-selected="true"]').should(
        'have.text',
        original.name
      );
      cy.get('[data-slot="canvas-relational-tree-cancel"]:visible').click();
      cy.get(editor).should(($current) =>
        expect($current.find(pendingRead)).to.have.length(before)
      );
    });
  });

  it('saves an unfinished Model with two Reads of an unplaced Source when closing the editor', () => {
    const source = stubUnplacedSource();
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    openModel();
    dragProjectInput(source.id, 'connections');
    cy.get(pending).should('have.length', 1);
    cy.get('[data-slot="canvas-relational-tree-cancel"]:visible').click();
    cy.get(pending).should('not.exist');
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
    dragProjectInput(source.id, 'connections');
    cy.get('[data-slot="canvas-relational-output-input-port"]').focus().type('{del}');
    cy.get('[data-slot="canvas-relational-output-input-port"]').should(
      'not.have.attr',
      'data-connected'
    );
    dragWorkbenchSource(source.name);
    const pendingReads = `${pending}[data-operator="read"]`;
    let positions: ReturnType<typeof pendingReadPositions>;
    cy.get(pendingReads)
      .should('have.length', 2)
      .then(($reads) => {
        positions = pendingReadPositions($reads);
      });
    cy.get('[data-slot="canvas-model-tab-close"]').click();
    cy.get('[data-slot="canvas-draft-apply"]').should('be.enabled').click();
    cy.get('[data-slot="canvas-model-editor"]').should('not.exist');
    cy.wrap(null).should(() => {
      const writes = getE2eApiCalls('/workspace/graph/draft', 'PUT');
      expect(writes, 'one protected draft save').to.have.length(1);
      assertSavedUnfinishedComposition(writes[0]!.body, source.id, Object.keys(positions));
    });
    visitWorkbenchCanvas();
    openModel();
    cy.get(pendingReads).should(($reads) => {
      expect(pendingReadPositions($reads)).to.deep.equal(positions);
    });
    cy.get('[data-slot="canvas-relational-output-input-port"]').should(
      'not.have.attr',
      'data-connected'
    );
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(1));
  });

  it('reuses one physical dependency for repeated drops through Cancel, Apply and reopen', () => {
    const initial = stubWorkbenchScenario('saved-join');
    const source = initial.nodes.find((node) => node.role === 'input')!;
    cy.viewport(1280, 800);
    visitWorkbenchCanvas();
    openModel();
    let saved: ReturnType<typeof assertSavedPhysicalOccurrences>;
    assertPhysicalInputCatalogue(source.id);
    dragProjectInput(source.id, 'connections');
    dragWorkbenchSource(source.name);
    cy.get(pending).should('have.length', 2);
    cy.get('[data-slot="canvas-relational-tree-cancel"]:visible').click();
    cy.get(pending).should('not.exist');
    cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
    dragProjectInput(source.id, 'connections');
    dragWorkbenchSource(source.name);
    cy.get(pending).should('have.length', 2);
    cy.get('[data-slot="canvas-relational-tree-apply"]:visible').click();
    cy.wrap(null).should(() => {
      saved = assertSavedPhysicalOccurrences(initial, source);
    });
    revisitWorkbenchCanvas(() => visitWorkbenchCanvas());
    openModel();
    cy.get(pending)
      .should('have.length', 2)
      .then(($cards) => {
        expect(
          [...$cards].map((card) => card.getAttribute('data-relation-id')).sort()
        ).to.deep.equal([...saved.ids].sort());
        for (const alias of saved.aliases) expect($cards.text()).to.contain(alias);
      });
    cy.then(() => {
      const calls = getE2eApiCalls('/workspace/graph/draft', 'PUT');
      expect(calls.length - saved.writesBeforeReload, 'reload adds zero draft writes').to.equal(0);
      expect(JSON.stringify(calls), 'the acknowledged write ledger remains intact').to.equal(
        saved.ledgerFingerprint
      );
    });
  });
});
