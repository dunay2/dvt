/** Completed operations keep layout, never a historical terminal snapshot. */
import type { WorkspaceGraphAuthoringDraft } from '@dvt/contracts';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { getE2eApiCalls, installE2eApiFetchStub } from '../../support/e2eApiStub';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import {
  readWorkbenchCardPosition,
  verifyCompleteTreeFit,
} from '../../support/relationalWorkbench/geometry';
import {
  connectWorkbenchProducer,
  openWorkbenchModel,
  revisitWorkbenchCanvas,
  visitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';
import {
  semanticDocumentFromWrite,
  semanticWrites,
} from '../../support/relationalWorkbench/persistence';
import { moveWorkbenchCard, panWorkbenchViewport } from '../../support/relationalWorkbench/pointer';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

describe('Completed relational layout persistence', () => {
  it('restores moved sources, JOIN and output after close and reload without Apply', () => {
    stubWorkbenchScenario('saved-join');
    cy.viewport(1200, 680);
    visitWorkbenchCanvas();
    openWorkbenchModel();
    const selectors = [
      '[data-slot="canvas-relational-tree-node"][data-operator="read"]',
      '[data-slot="canvas-relational-tree-node"][data-operator="join"]',
      '[data-slot="canvas-relational-tree-output-open"]',
    ];
    const placed = new Map<string, { x: number; y: number }>();
    for (const selector of selectors) {
      verifyCompleteTreeFit('[data-slot="canvas-relational-tree-viewport"]');
      moveWorkbenchCard(selector, 35, 40);
      cy.get(selector)
        .first()
        .then(($card) => {
          const host = $card[0]!.closest<HTMLElement>('[data-relational-card-id]')!;
          placed.set(host.dataset.relationalCardId!, readWorkbenchCardPosition(host));
        });
    }
    const assertRetained = (): void => {
      cy.then(() => {
        expect(placed.size).to.equal(3);
        for (const [id, position] of placed) {
          cy.get(`[data-relational-card-id="${id}"]`).should(($card) => {
            const restored = readWorkbenchCardPosition($card[0]!);
            expect(restored.x).to.be.closeTo(position.x, 0.001);
            expect(restored.y).to.be.closeTo(position.y, 0.001);
          });
        }
        expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0);
        expect(getE2eApiCalls(/\/(data-sample|preview|runs|execute)(\/|$)/)).to.have.length(0);
      });
    };
    cy.get('[data-slot="canvas-model-tab-close"]').click();
    openWorkbenchModel();
    assertRetained();
    cy.on('window:before:load', installE2eApiFetchStub);
    revisitWorkbenchCanvas(() => {
      cy.reload();
    });
    openWorkbenchModel();
    assertRetained();
  });

  for (const signed of [false, true]) {
    it(`keeps ${signed ? 'signed' : 'nonnegative'} moved cards through Apply, reload and a later canonical root insertion`, () => {
      stubWorkbenchScenario('saved-join');
      cy.viewport(1200, 680);
      visitWorkbenchCanvas();
      openWorkbenchModel();
      verifyCompleteTreeFit('[data-slot="canvas-relational-tree-viewport"]');
      assertModelDraftIsDurable();
      cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));
      const join = '[data-slot="canvas-relational-tree-node"][data-operator="join"]';
      let relationId = '';
      let moved = { x: 0, y: 0 };
      let persistedPosition: unknown;
      let rootId = '';
      if (signed) {
        panWorkbenchViewport('[data-slot="canvas-relational-tree-viewport"]', 240, 160);
        cy.get(join).then(($card) => {
          const before = readWorkbenchCardPosition($card[0]!);
          const tree = Cypress.$('[data-slot="canvas-relational-tree"]')[0]!;
          const zoom = Number(tree.style.zoom);
          moveWorkbenchCard(join, -(before.x + 80) * zoom, -(before.y + 60) * zoom);
        });
      } else moveWorkbenchCard(join, 40, 48);
      cy.get(join).then(($card) => {
        relationId = $card.attr('data-relation-id')!;
        moved = readWorkbenchCardPosition($card[0]!);
        if (signed) {
          expect(moved.x).to.be.lessThan(0);
          expect(moved.y).to.be.lessThan(0);
        }
      });
      cy.then(() => expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(0));

      const filterValues = ['active', 'inactive'] as const;
      for (const iteration of [1, 2]) {
        // Each new root must supersede the previous root; retained layout has no terminal authority.
        cy.get('[data-slot="canvas-relational-output-input-port"]').focus().type('{del}');
        workbenchOperation('filter').click();
        if (iteration === 1) cy.get(join).closest('li').as('producer');
        else
          cy.then(() =>
            cy
              .get(`[data-slot="canvas-relational-tree-node"][data-relation-id="${rootId}"]`)
              .closest('li')
              .as('producer')
          );
        cy.get('[data-pending-operation="true"]').last().as('filter');
        connectWorkbenchProducer({ producer: '@producer', consumer: '@filter' });
        const currentValue = filterValues[iteration - 1]!;
        cy.get('[data-slot="canvas-relational-operator-form"] input').type(currentValue);
        cy.get('[data-slot="canvas-relational-operator-form"] button[type="submit"]').click();
        connectWorkbenchProducer({
          producer: '@filter',
          consumer: '[data-slot="canvas-relational-output-input-port"]',
          port: null,
        });
        cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
        cy.wrap(null).should(() => {
          const writes = semanticWrites('join-transform');
          expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(iteration);
          expect(writes).to.have.length(iteration);
          const { draft } = writes.at(-1)!.body as { draft: WorkspaceGraphAuthoringDraft };
          const retained = draft.nodes.find((node) => node.id === 'join-transform')?.metadata
            ?.relationalAuthoringDraft;
          expect(retained).to.deep.equal({
            version: 'v1',
            sources: [],
            operations: [],
            positions: (retained as { positions: unknown }).positions,
          });
          const positions = (retained as { positions: Record<string, { x: number; y: number }> })
            .positions;
          const position = positions[relationId]!;
          expect(position.x).to.be.closeTo(moved.x, 0.001);
          expect(position.y).to.be.closeTo(moved.y, 0.001);
          if (iteration === 1) persistedPosition = position;
          else expect(position).to.deep.equal(persistedPosition);
          const { index } = deriveSubstraitSchemas(
            decodeDvtSubstraitSemanticDocument(semanticDocumentFromWrite(writes.at(-1)!))
          );
          const filterIds = [...index.relations]
            .filter(([, entry]) => entry.relation.relType.case === 'filter')
            .map(([id]) => id);
          expect(filterIds).to.have.length(iteration);
          expect(Object.keys(positions)).to.have.members([relationId, ...filterIds]);
          rootId = index.rootId;
        });
        cy.get('[data-slot="canvas-model-tab-close"]').click();
        visitWorkbenchCanvas();
        openWorkbenchModel();
        cy.get(join).should(($card) => {
          const restored = readWorkbenchCardPosition($card[0]!);
          expect(restored.x).to.be.closeTo(moved.x, 1);
          expect(restored.y).to.be.closeTo(moved.y, 1);
        });
        cy.get('[data-slot="canvas-relational-tree-node"][data-operator="filter"]')
          .should('have.length', iteration)
          .and('contain.text', "'active'")
          .and('contain.text', `'${currentValue}'`);
        cy.get('[data-slot="canvas-relational-output-edge"]').should('exist');
        cy.get('[data-slot="canvas-relational-tree-output"]').should(($output) => {
          const output = $output[0];
          if (output === undefined) throw new Error('Expected the relational Output card.');
          const root = output.ownerDocument.querySelector(
            `[data-slot="canvas-relational-tree-node"][data-relation-id="${rootId}"]`
          );
          if (root === null) throw new Error('Expected the current canonical root card.');
          expect(output.getBoundingClientRect().left).to.be.greaterThan(
            root.getBoundingClientRect().right
          );
        });
        cy.then(() => {
          expect(getE2eApiCalls('/workspace/graph/draft', 'PUT')).to.have.length(iteration);
          expect(getE2eApiCalls(/\/(data-sample|preview|runs|execute)(\/|$)/)).to.have.length(0);
        });
      }
      verifyCompleteTreeFit('[data-slot="canvas-relational-tree-viewport"]');
      cy.screenshot('layout-retained-canonical-root', { capture: 'viewport' });
    });
  }
});
