/** Owned concern: CrossRel authoring, contextual removal and revision-bound selected-stage preview. */
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

import { decodeDvtSubstraitSemanticDocument } from '../../../src/app/views/canvas/canvasDvtSubstraitSemanticDocument';
import { getE2eApiCalls } from '../../support/e2eApiStub';
import { pressNativeKey } from '../../support/nativeKeyboard';
import {
  visitWorkbenchCanvas,
  revisitWorkbenchCanvas,
  openWorkbenchModel,
  revealWorkbenchCard,
  dragWorkbenchSource,
  connectWorkbenchProducer,
} from '../../support/relationalWorkbench/navigation';
import { workbenchOperation } from '../../support/relationalWorkbench/operationMenu';
import {
  semanticWrites,
  semanticDocumentFromWrite,
  stubSavedWorkbenchSample,
} from '../../support/relationalWorkbench/persistence';
import { hoverWorkbenchCard } from '../../support/relationalWorkbench/pointer';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

function authorWorkbenchCrossChain(): void {
  openWorkbenchModel('join-transform');
  for (const [index, source] of ['customers', 'orders', 'shipments'].entries()) {
    dragWorkbenchSource(source);
    cy.contains('[data-slot="canvas-relational-tree-node"][data-operator="read"]', source)
      .closest('li')
      .as(`source${index}`, { type: 'static' });
    if (index === 0) continue;
    workbenchOperation('cross_join').click();
    cy.get('[data-pending-operation="true"]').last().as(`cross${index}`, { type: 'static' });
    connectWorkbenchProducer({
      producer: index === 1 ? '@source0' : '@cross1',
      consumer: `@cross${index}`,
      port: 0,
    });
    connectWorkbenchProducer({
      producer: `@source${index}`,
      consumer: `@cross${index}`,
      port: 1,
    });
  }
  cy.get('[data-slot="canvas-relational-cross-warning"]').should('be.visible');
  cy.get('[data-slot="dvt-substrait-join-predicate-editors"]').should('not.exist');
  cy.get('[data-slot="canvas-relational-tree-draft"] [data-operator="cross"]').should(
    'have.length',
    2
  );
  connectWorkbenchProducer({
    producer: '@cross2',
    consumer: '[data-slot="canvas-relational-output-input-port"]',
    port: null,
  });
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
}

function sampledRelations(): (string | null)[] {
  return getE2eApiCalls(/\/data-sample/, 'GET').map((call) =>
    call.url.searchParams.get('relationId')
  );
}

function sampleOtherCross(): void {
  const preview = '[data-slot="canvas-operation-data-preview"]';
  cy.get(preview)
    .invoke('attr', 'data-relation-id')
    .then((sampled) => {
      cy.get('[data-slot="canvas-relational-tree-node"][data-operator="cross"]')
        .not(`[data-relation-id="${sampled}"]`)
        .should('have.length', 1)
        .as('inspectedCross')
        .focus();
      pressNativeKey('Enter');
      cy.get('[data-slot="canvas-relational-inspection-branches"] dt').should(
        'have.length.at.least',
        2
      );
      cy.get(preview).should('not.exist');
      cy.get('@inspectedCross')
        .invoke('attr', 'data-relation-id')
        .then((inspected) => {
          expect(sampledRelations()).to.deep.equal([sampled]);
          cy.get('[data-slot="canvas-operation-data-selection"]').should(
            'have.attr',
            'data-relation-id',
            inspected
          );
          cy.get('[data-slot="canvas-selected-operation-sample"]').click();
          cy.get(preview).should('have.attr', 'data-relation-id', inspected);
          cy.get(preview + ' table')
            .should('contain.text', 'C-001')
            .then(() => {
              expect(sampledRelations()).to.deep.equal([sampled, inspected]);
            });
        });
    });
}

describe('Workbench cross', () => {
  beforeEach(() => {
    stubWorkbenchScenario('pending-chain');
    stubSavedWorkbenchSample();
  });
  it('authors CROSS JOIN explicitly, previews a selected stage and survives reload', () => {
    cy.viewport(1400, 900);
    visitWorkbenchCanvas();

    authorWorkbenchCrossChain();

    cy.wrap(null).should(() => {
      const write = semanticWrites('join-transform').at(-1);
      expect(write).not.to.equal(undefined);
      if (write == null) return;
      const { index } = deriveSubstraitSchemas(
        decodeDvtSubstraitSemanticDocument(semanticDocumentFromWrite(write))
      );
      const entries = [...index.relations.values()];
      expect(entries.filter((entry) => entry.relation.relType.case === 'read')).to.have.length(3);
      expect(entries.filter((entry) => entry.relation.relType.case === 'cross')).to.have.length(2);
    });

    hoverWorkbenchCard('[data-operator="cross"]');
    cy.get('[data-operator="cross"]')
      .first()
      .parent()
      .find('[data-slot="canvas-node-execute"]')
      .focus()
      .click();
    cy.get('[data-slot="canvas-operation-data-preview"] table').should('contain.text', 'C-001');
    cy.get('[data-slot="canvas-operation-data-preview"] header h2').should(
      'contain.text',
      'CROSS JOIN'
    );
    cy.get(
      '[data-slot="canvas-operation-data-preview"] header [data-slot="live-preview-facts"]'
    ).should('contain.text', 'LIVE');
    sampleOtherCross();

    revealWorkbenchCard('@inspectedCross');
    cy.get('@inspectedCross').should('have.attr', 'aria-selected', 'true').rightclick();
    cy.get('[data-slot="canvas-relational-remove-source"]').should('be.visible').click();
    cy.get('[data-slot="canvas-card-removal-confirm"]').click();
    cy.get('[data-slot="canvas-relational-tree-draft"] [data-operator="cross"]').should(
      'have.length',
      1
    );
    cy.get('[data-slot="canvas-relational-tree-cancel"]').click();
    cy.get('[data-slot="canvas-relational-tree"] [data-operator="cross"]').should('have.length', 2);

    cy.get('[data-slot="canvas-model-tab-close"]').click();
    revisitWorkbenchCanvas();
    openWorkbenchModel('join-transform');
    cy.get('[data-slot="canvas-relational-tree"] [data-operator="cross"]').should('have.length', 2);
  });
});
