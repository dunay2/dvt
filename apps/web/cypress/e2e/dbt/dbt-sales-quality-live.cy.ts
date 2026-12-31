/** Each quality control must fail on the intended fixture and pass again on a corrected revision. */
import { DbtProjectGraphProjectionSchema } from '@dvt/contracts';

import { getVisibleCanvasNode } from '../../support/canvasExecutionSelection';
import {
  inspectCommandRun,
  readCommandReceipt,
  submitDbtCommand,
} from '../../support/dbtFileProjection/commandRun';
import { visitObservedDbtProject } from '../../support/dbtFileProjection/observedRun';
import {
  customerDirectory,
  executeSale,
  salesOrders,
  staging,
} from '../../support/dbtFileProjection/salesExecution';
import { exerciseSchema, startExercise } from '../../support/dbtFileProjection/salesProject';
import { salesFiles as files } from '../../support/dbtFileProjection/salesTemplates';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import { requestLiveDbtProjectGraph } from '../../support/dbtProjectLive';
import { hasLiveProtectedRuntimeEnv } from '../../support/liveProtectedRuntime';

const root = 'sales_quality';
const schema = exerciseSchema(root);

function checkTests(fails: boolean): void {
  requestLiveDbtProjectGraph(root, root).then(({ body }) => {
    const graph = DbtProjectGraphProjectionSchema.parse(body);
    const tests = graph.nodes.filter((node) => node.resourceType === 'test');
    for (const name of [
      'invalid_orders',
      'unique_stg_orders_order_id',
      'non_negative_stg_orders_amount',
    ]) {
      const matches = tests.filter((node) => node.name === name);
      expect(matches, name).to.have.length(1);
      executeSale(root, { id: matches[0]!.uniqueId, command: 'test', readsStage: true, fails });
    }
  });
}

function audit(bad: boolean): void {
  verifyWarehouse(
    'select order_id, amount, status from ' + schema + '.sales_orders where customer_id=2',
    [bad ? ['101', '-40', 'invalid'] : ['102', '40', 'paid']]
  );
  checkTests(bad);
}

function readDocumentation(): void {
  visitObservedDbtProject(root, root, []);
  cy.get('.react-flow__node[data-id="' + staging + '"]', { timeout: 90_000 }).should('exist');
  cy.get('.react-flow__controls-fitview').click();
  getVisibleCanvasNode(staging).find('[data-slot="graph-node-card-title"]').click();
  cy.get('[data-slot="canvas-node-workbench-tab-general"]').should('be.visible').click();
  cy.get('[data-slot="dbt-yaml-description-input"]')
    .scrollIntoView()
    .invoke('val')
    .should('contain', 'Each row represents one order');
  cy.get('[data-slot="canvas-node-workbench-tab-columns"]').click();
  cy.get('[data-slot="canvas-node-workbench-overlay"]').should(
    'contain.text',
    'Stable order identifier'
  );
}

function checkCatalog(): void {
  submitDbtCommand({
    root,
    canvas: root,
    operation: { command: 'docs generate', resourceId: staging },
  }).then((path) => {
    inspectCommandRun(path, [staging]);
    readCommandReceipt({
      step: staging,
      command: 'docs generate',
      checkView: () => {
        cy.get('[data-slot="dbt-catalog"]').should('be.visible').and('contain.text', '2 / 5');
      },
      check: ({ observations }) => {
        expect(observations.catalog?.documented).to.equal(true);
        expect(observations.catalog?.columns.map((column) => column.name)).to.deep.equal([
          'order_id',
          'customer_id',
          'amount',
          'status',
          'updated_at',
        ]);
      },
    });
  });
}

describe('Sales data tests and documentation', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
  });
  it('distinguishes singular, generic and custom failures through two good loads and one bad input', () => {
    const project = startExercise(root, [
      files.customers,
      files.singular,
      files.custom,
      files.quality,
      files.docs,
    ]);
    readDocumentation();
    executeSale(root, { id: customerDirectory, command: 'seed' });
    executeSale(root, { id: salesOrders, command: 'seed' });
    audit(false);
    checkCatalog();
    project.change(files.orders, (text) => text.replace('102,2,40,paid', '101,2,-40,invalid'));
    executeSale(root, { id: salesOrders, command: 'seed' });
    audit(true);
    project.restore(files.orders);
    executeSale(root, { id: salesOrders, command: 'seed' });
    audit(false);
    project.verify();
  });
});
