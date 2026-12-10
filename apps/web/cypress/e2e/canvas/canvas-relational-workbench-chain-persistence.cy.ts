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
    const join = '[data-slot="canvas-relational-tree-node"][data-presentation="inner_join"]';
    const edges = '[data-slot="canvas-relational-pending-edge"]';
    for (const [port, name] of ['customers', 'orders'].entries()) {
      const read = '[data-slot="canvas-relational-tree-node"][data-operator="read"]';
      cy.contains(read, name).should('be.visible').as('detached', { type: 'static' });
      revealWorkbenchCard('@detached');
      cy.get(join)
        .should('be.visible')
        .then(([$join]) => {
          cy.get('@detached').then(([$source]) => {
            const from = $source.getBoundingClientRect();
            const to = $join!.getBoundingClientRect();
            moveWorkbenchCard(
              '@detached',
              to.left + to.width / 2 - (from.left + from.width / 2),
              to.top + to.height / 2 - (from.top + from.height / 2),
              (card) => expect(card.dataset.dragging).to.equal('true')
            );
          });
        });
      cy.get(`${edges}[data-port="${port}"]`).should('exist');
    }
    cy.get(edges).should('have.length', 2);
    cy.get('[data-slot="canvas-staged-operation-inspector"]').should('contain.text', 'customer_id');
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get(edges).should('not.exist');
    cy.wrap(null).should(() => expect(semanticWrites('join-transform')).to.have.length(0));
  });

  for (const change of ['reorder', 'rename'] as const) {
    it(`preserves a saved pending Read or explicitly rejects incompatible provenance (${change})`, () => {
      cy.viewport(1440, 900);
      visitWorkbenchCanvas();
      openWorkbenchModel();
      dragWorkbenchSource('customers');
      cy.get('[data-slot="canvas-relational-tree-apply"]').click();
      let savedOccurrence: unknown;
      let writeCount = 0;
      const pendingWrite = (): ReturnType<typeof getE2eApiCalls>[number] | undefined =>
        getE2eApiCalls('/workspace/graph/draft', 'PUT')
          .reverse()
          .find((call) => {
            const { draft } = call.body as { draft: WorkspaceGraphAuthoringDraft };
            return draft.nodes.some(
              (node) =>
                node.id === 'join-transform' && node.metadata?.relationalAuthoringDraft != null
            );
          });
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
        const producer = draft.nodes.find((node) => node.id === pending.sources[0]!.sourceNodeId)!;
        const columns = producer.metadata!.columns as Array<{ name: string }>;
        // The stateful transport now returns refreshed source metadata, without touching the saved Read.
        if (change === 'reorder') columns.reverse();
        else columns[0]!.name = 'renamed_customer_id';
        const workspace = draft.canvases?.find(
          (canvas) => canvas.canvas.id === draft.activeCanvasId
        );
        const scopedProducer = workspace?.nodes.find((node) => node.id === producer.id);
        if (scopedProducer?.metadata != null) scopedProducer.metadata.columns = columns;
        WorkspaceGraphAuthoringDraftSchema.parse(draft);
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
    const assertCardOutput = ({
      input,
      output,
      outputColumns,
    }: Readonly<{ input: string; output: string; outputColumns: string }>): void => {
      const card = '.react-flow__node[data-id="join-transform"]';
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
    };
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
    cy.get('[data-slot="bottom-operational-drawer-data"] table').should('contain.text', 'C-001');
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
