/** Owned concern: a four-source chain saves once, previews only on request and survives reopening. */
import {
  DvtRelationalAuthoringDraftV1Schema,
  WorkspaceGraphAuthoringDraftSchema,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { getE2eApiCalls } from '../../support/e2eApiStub';
import { authorFourSourceChain } from '../../support/relationalWorkbench/joinChain';
import {
  visitWorkbenchCanvas,
  revisitWorkbenchCanvas,
  openWorkbenchModel,
  connectWorkbenchProducer,
  previewWorkbenchModel,
  dragWorkbenchSource,
  revealWorkbenchCard,
} from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';
import {
  semanticWrites,
  semanticDocumentFromWrite,
} from '../../support/relationalWorkbench/persistence';
import { stubSavedWorkbenchSample } from '../../support/relationalWorkbench/persistence';
import { moveWorkbenchCard } from '../../support/relationalWorkbench/pointer';
import { savedOutputs } from '../../support/relationalWorkbench/savedOutputs';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

const joinHeader = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
const compactInputs = '[data-slot="canvas-join-compact-input"]';
const compactToggle = '[data-slot="canvas-join-compact-toggle"]';

function assertCardOutput({
  input,
  output,
  outputColumns,
}: Readonly<{ input: string; output: string; outputColumns: string }>): void {
  const card = '.react-flow__node[data-id="join-transform"]';
  cy.get('[data-testid="canvas-viewport"]:visible').then(($viewport) => {
    if ($viewport.is('[data-overview]')) {
      cy.wrap($viewport).find('[data-slot="canvas-card-density"]').click();
    }
  });
  cy.get('[data-testid="canvas-viewport"]:visible').should('not.have.attr', 'data-overview');
  cy.then(() => {
    const { outputs } = savedOutputs();
    expect(outputs, 'the four-source chain publishes eight fields').to.have.length(8);
    const writes = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
    const samples = getE2eApiCalls(/\/data-sample$/, 'GET').length;
    cy.get(`${card} [role="tab"]`)
      .contains(`${output} (${outputs.length})`)
      .should('have.attr', 'aria-label', `${outputColumns} (${outputs.length})`)
      .click();
    cy.get(`${card} [data-slot="graph-node-column-toggle"]`).then(($toggle) => {
      if ($toggle.attr('aria-expanded') === 'false') cy.wrap($toggle).click();
    });
    cy.get(`${card} [data-slot="graph-node-column-piece"]`).should(($fields) => {
      expect([...$fields].map((field) => field.getAttribute('data-column-name'))).to.deep.equal(
        outputs.slice(0, 5).map((field) => field.displayName)
      );
    });
    cy.get(`${card} [data-slot="graph-node-column-output-state"]`).should('not.exist');
    cy.get(`${card} [role="tab"]`).contains(input).click();
    cy.get(`${card} [role="tab"]`).contains(output).click();
    cy.then(() => {
      expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(writes);
      expect(getE2eApiCalls(/\/data-sample$/, 'GET')).to.have.length(samples);
    });
  });
}

function dropOriginOnJoin(name: string): void {
  const read = '[data-slot="canvas-relational-tree-node"][data-operator="read"]';
  cy.get('[data-slot="canvas-relational-tree-fit"]').click();
  cy.contains(read, name).should('be.visible').as('detached', { type: 'static' });
  revealWorkbenchCard('@detached');
  cy.get(joinHeader)
    .should('be.visible')
    .then(([$join]) => {
      cy.get('@detached').then(([$source]) => {
        const from = $source.getBoundingClientRect();
        const to = $join!.getBoundingClientRect();
        moveWorkbenchCard(
          '@detached',
          to.left + to.width / 2 - (from.left + from.width / 2),
          to.top + to.height / 2 - (from.top + from.height / 2)
        );
      });
    });
  cy.contains(compactInputs, name).should('exist');
}

describe('Workbench chain-persistence', () => {
  beforeEach(() => {
    stubWorkbenchScenario('pending-chain');
    stubSavedWorkbenchSample();
  });

  it('connects detached cards by dropping onto the JOIN body', () => {
    cy.viewport(1280, 800);
    visitWorkbenchCanvas('es');
    openWorkbenchModel('join-transform');
    for (const [index, source] of ['customers', 'orders'].entries()) {
      dragWorkbenchSource(source, { x: 85, y: 80 + index * 110 });
    }
    workbenchOperation('inner_join').click();
    const edges = '[data-slot="canvas-relational-pending-edge"]';
    for (const name of ['customers', 'orders']) dropOriginOnJoin(name);
    cy.get(compactInputs).should('have.length', 2);
    cy.get(edges).should('not.exist');
    cy.get(compactToggle).should('have.attr', 'aria-pressed', 'true').click();
    cy.get(edges).should('have.length', 2);
    const groupToggle = '[data-slot="canvas-relational-compact-all"]';
    cy.get(groupToggle).should('have.attr', 'aria-pressed', 'false').click();
    cy.get(compactInputs).should('have.length', 2);
    cy.get(groupToggle).should('have.attr', 'aria-pressed', 'true').click();
    cy.get(edges).should('have.length', 2);
    cy.get('[data-slot="canvas-staged-operation-inspector"]').should('contain.text', 'customer_id');
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get(edges).should('not.exist');
    cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(0));
  });

  it('extends the compact terminal JOIN to four origins and preserves its first LEFT JOIN', () => {
    cy.viewport(1440, 900);
    visitWorkbenchCanvas('es');
    openWorkbenchModel('join-transform');
    const sources = ['customers', 'orders', 'shipments', 'tickets'];
    dragWorkbenchSource(sources[0]!, { x: 85, y: 80 });
    dragWorkbenchSource(sources[1]!, { x: 85, y: 190 });
    workbenchOperation('left_join').click();
    for (const source of sources.slice(0, 2)) dropOriginOnJoin(source);
    connectWorkbenchProducer({
      producer: '[data-compact-join]',
      consumer: '[data-slot="canvas-relational-output-input-port"]',
      port: null,
    });
    for (const source of sources.slice(2)) {
      dragWorkbenchSource(source, { x: 85, y: 190 });
      dropOriginOnJoin(source);
    }
    cy.get(joinHeader).should('have.length', 1);
    cy.get(compactInputs).should('have.length', 4);
    cy.get('[data-slot="canvas-join-compact-stage"]').should('have.length', 2);
    cy.get('[data-compact-join][data-selected="true"]').should(($card) => {
      const card = $card[0]!.getBoundingClientRect();
      const viewport = $card.closest('[data-slot="canvas-relational-tree-draft-viewport"]')[0]!;
      const toolbar = viewport.parentElement!.querySelector(
        '[data-slot="canvas-relational-tree-zoom-controls"]'
      )!;
      expect(card.top).to.be.at.least(viewport.getBoundingClientRect().top);
      expect(card.bottom, 'the full JOIN is above the zoom controls').to.be.at.most(
        toolbar.getBoundingClientRect().top
      );
    });
    cy.contains('[data-slot="canvas-join-compact-stage"]', 'LEFT JOIN')
      .scrollIntoView()
      .should('be.visible')
      .click();
    cy.get('[data-slot="canvas-staged-operation-inspector"]').should('contain.text', 'LEFT JOIN');
    cy.get(compactToggle).click();
    cy.get(joinHeader).should('have.length', 3);
    cy.get('[data-slot="canvas-relational-tree-node"][data-operator="read"]').should(
      'have.length',
      4
    );
    cy.get('[data-slot="canvas-relational-tree-apply"]').click();
    cy.wrap(null).should(() => {
      const [save] = semanticWrites('join-transform');
      expect(save).to.exist;
      const { index } = deriveSubstraitSchemas(
        decodeDvtSubstraitSemanticDocument(semanticDocumentFromWrite(save!))
      );
      const joins = [...index.relations.values()].flatMap(({ relation }) =>
        relation.relType.case === 'join' ? [relation.relType.value.type] : []
      );
      expect(joins).to.have.length(3);
      expect(new Set(joins).size).to.equal(2);
    });
    cy.get('[data-slot="canvas-model-tab-close"]').click();
    revisitWorkbenchCanvas();
    openWorkbenchModel('join-transform');
    cy.get(joinHeader).should('have.length', 3);
    cy.contains(joinHeader, 'LEFT JOIN').should('exist');
  });

  const pendingWrite = (): ReturnType<typeof getE2eApiCalls>[number] | undefined =>
    getE2eApiCalls('/workspace/graph/draft', 'PUT')
      .reverse()
      .find((call) => {
        const { draft } = call.body as { draft: WorkspaceGraphAuthoringDraft };
        return draft.nodes.some(
          (node) => node.id === 'join-transform' && node.metadata?.relationalAuthoringDraft != null
        );
      });

  function refreshSource(
    draft: WorkspaceGraphAuthoringDraft,
    sourceId: string,
    change: 'reorder' | 'rename'
  ): void {
    const producer = draft.nodes.find((node) => node.id === sourceId)!;
    const columns = producer.metadata!.columns as Array<{ name: string }>;
    // The stateful transport now returns refreshed source metadata, without touching the saved Read.
    if (change === 'reorder') columns.reverse();
    else columns[0]!.name = 'renamed_customer_id';
    const workspace = draft.canvases?.find((canvas) => canvas.canvas.id === draft.activeCanvasId);
    const scopedProducer = workspace?.nodes.find((node) => node.id === producer.id);
    if (scopedProducer?.metadata != null) scopedProducer.metadata.columns = columns;
    WorkspaceGraphAuthoringDraftSchema.parse(draft);
  }

  for (const change of ['reorder', 'rename'] as const) {
    it(`preserves a saved pending Read or explicitly rejects incompatible provenance (${change})`, () => {
      cy.viewport(1440, 900);
      visitWorkbenchCanvas();
      openWorkbenchModel();
      dragWorkbenchSource('customers');
      cy.get('[data-slot="canvas-relational-tree-apply"]').click();
      let savedOccurrence: unknown;
      let writeCount = 0;
      cy.wrap(null).should(() => {
        expect(pendingWrite(), 'Apply persists the incomplete authoring snapshot').not.to.equal(
          undefined
        );
      });
      cy.then(() => {
        const write = pendingWrite()!;
        writeCount = getE2eApiCalls('/workspace/graph/draft', 'PUT').length;
        const { draft } = write.body as { draft: WorkspaceGraphAuthoringDraft };
        const model = draft.nodes.find((node) => node.id === 'join-transform')!;
        const pending = DvtRelationalAuthoringDraftV1Schema.parse(
          model.metadata?.relationalAuthoringDraft
        );
        expect(pending.sources).to.have.length(1);
        savedOccurrence = structuredClone(pending.sources[0]);
        refreshSource(draft, pending.sources[0]!.sourceNodeId, change);
      });
      cy.get('[data-slot="canvas-model-tab-close"]').click();
      revisitWorkbenchCanvas();
      openWorkbenchModel();
      if (change === 'rename') {
        cy.get('[data-slot="canvas-relational-tree-unavailable"]').should('be.visible');
        cy.get('[data-slot="canvas-relational-tree-apply"]').should('not.exist');
      } else {
        cy.get('[data-pending="true"][data-operator="read"]').should('contain.text', 'customers');
        cy.get('[data-slot="canvas-relational-tree-unavailable"]').should('not.exist');
      }
      cy.then(() => {
        const writes = getE2eApiCalls('/workspace/graph/draft', 'PUT');
        expect(writes, 'reopening never rewrites the draft').to.have.length(writeCount);
        const { draft } = pendingWrite()!.body as { draft: WorkspaceGraphAuthoringDraft };
        const pending = DvtRelationalAuthoringDraftV1Schema.parse(
          draft.nodes.find((node) => node.id === 'join-transform')!.metadata
            ?.relationalAuthoringDraft
        );
        expect(pending.sources[0]).to.deep.equal(savedOccurrence);
        expect(getE2eApiCalls(/\/data-sample$/, 'GET')).to.have.length(0);
      });
      cy.screenshot(`pending-source-identity-${change}`);
    });
  }
  it('saves the complete chain before an explicit model sample and reloads it', () => {
    authorFourSourceChain();
    cy.get('[data-slot="canvas-relational-tree-apply"]').click();
    cy.wrap(null).should(() => {
      const saves = semanticWrites('join-transform');
      expect(saves).to.have.length(1);
      const { index } = deriveSubstraitSchemas(
        decodeDvtSubstraitSemanticDocument(semanticDocumentFromWrite(saves[0]!))
      );
      const entries = [...index.relations.values()];
      expect(entries.filter((entry) => entry.relation.relType.case === 'read')).to.have.length(4);
      expect(entries.filter((entry) => entry.relation.relType.case === 'join')).to.have.length(3);
    });
    cy.then(() => expect(getE2eApiCalls(/\/data-sample$/, 'GET')).to.have.length(0));
    previewWorkbenchModel();
    cy.get('[data-slot="bottom-operational-drawer-data"]')
      .should('have.css', 'padding', '0px')
      .find('table')
      .should('contain.text', 'C-001');
    cy.screenshot('semantic-editor-data-preview');
    cy.get('[data-slot="canvas-model-tab-close"]').click();
    cy.get('html').should('have.attr', 'lang', 'es');
    assertCardOutput({ input: 'Entrada', output: 'Salida', outputColumns: 'Columnas de salida' });
    revisitWorkbenchCanvas();
    cy.get('html').should('have.attr', 'lang', 'en');
    assertCardOutput({ input: 'Input', output: 'Output', outputColumns: 'Output columns' });
    openWorkbenchModel('join-transform');
    cy.get('[data-slot="canvas-relational-tree-node"][data-operator="join"]').should(
      'have.length',
      3
    );
  });
});
