/** Author an ORDER BY on a discovered PostgreSQL date and reload the saved Model. */
import { normalizeProjectCanvasDraft } from '../../../src/app/views/canvas/canvasProjectCanvasLifecycle';
import { assertModelDraftIsDurable } from '../../support/modelPersistence';
import {
  connectWorkbenchProducer,
  dragWorkbenchSource,
  openWorkbenchModel,
  revisitWorkbenchCanvas,
  stageWorkbenchUnary,
  visitWorkbenchCanvas,
} from '../../support/relationalWorkbench/navigation';
import { stubWorkbenchScenario } from '../../support/relationalWorkbench/scenario';

it('selects order_date as a descending sort key and preserves it when reopened', () => {
  const draft = stubWorkbenchScenario('pending-join');
  const source = draft.nodes.find((node) => node.id === 'source-orders')!;
  source.metadata = {
    ...source.metadata,
    columns: [
      { name: 'order_id', type: 'integer', nullable: true },
      { name: 'order_date', type: 'date', nullable: true },
    ],
  };
  Object.assign(draft, normalizeProjectCanvasDraft(draft));

  cy.viewport(1440, 900);
  visitWorkbenchCanvas();
  openWorkbenchModel();
  dragWorkbenchSource('orders');
  stageWorkbenchUnary({ operation: 'sort', producer: '[data-operator="read"]' });
  const inspector = '[data-slot="canvas-staged-operation-inspector"]';
  cy.get(inspector).find('select[aria-label="Field 1"]').select('order_date');
  cy.get(inspector).find('select[aria-label="Direction and nulls 1"]').select('DESC · NULLS LAST');
  cy.get(inspector).find('button[type="submit"]').click();
  cy.get('[data-operator="sort"]').closest('li').as('ordered');
  connectWorkbenchProducer({
    producer: '@ordered',
    consumer: '[data-slot="canvas-relational-output-input-port"]',
    port: null,
  });
  cy.get('[data-slot="canvas-relational-tree-apply"]').should('be.enabled').click();
  assertModelDraftIsDurable();
  revisitWorkbenchCanvas();
  openWorkbenchModel();
  cy.get('[data-operator="sort"]').click();
  cy.get('[data-slot="canvas-relational-edit"]').click();
  cy.get('[data-slot="canvas-relational-tree-inline-editor"]:visible').within(() => {
    cy.get('select[aria-label="Field 1"] option:selected').should('have.text', 'order_date');
    cy.get('select[aria-label="Direction and nulls 1"] option:selected').should(
      'have.text',
      'DESC · NULLS LAST'
    );
  });
});
