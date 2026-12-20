/** Trace two real seeds, inlined SQL, and a shared macro into two independent consumers. */
import {
  customerDirectory,
  executeSale,
  salesOrders,
} from '../../support/dbtFileProjection/salesExecution';
import { exerciseSchema, startExercise } from '../../support/dbtFileProjection/salesProject';
import { salesFiles as files } from '../../support/dbtFileProjection/salesTemplates';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import { hasLiveProtectedRuntimeEnv } from '../../support/liveProtectedRuntime';

const root = 'sales_models';
const schema = exerciseSchema(root);
const report = 'model.raven_sales.customer_sales';
const incremental = 'model.raven_sales.orders_incremental';

function beforeModels(): void {
  verifyWarehouse(
    "select table_name from information_schema.tables where table_schema='" +
      schema +
      "' and table_name in ('stg_orders','order_values','customer_sales')",
    []
  );
}

function ordersLoaded(): void {
  verifyWarehouse(
    'select order_id, amount, status from ' + schema + '.sales_orders order by order_id',
    [
      ['101', '100', 'paid'],
      ['102', '40', 'paid'],
      ['103', '25', 'refunded'],
      ['104', '80', 'pending'],
    ]
  );
}

function published(ada: string): void {
  verifyWarehouse(
    'select customer_name,total::int from ' + schema + '.customer_sales order by customer_id',
    [
      ['Ada', ada],
      ['Leo', '40'],
      ['Sam', '0'],
    ]
  );
  verifyWarehouse(
    "select table_name,table_type from information_schema.tables where table_schema='" +
      schema +
      "' and table_name in ('stg_orders','order_values','customer_sales') order by table_name",
    [
      ['customer_sales', 'BASE TABLE'],
      ['stg_orders', 'VIEW'],
    ]
  );
}

function observeBothModels(beforeStart: () => void, discount: boolean): void {
  executeSale(root, { id: report, command: 'run', readsStage: true, beforeStart });
  published(discount ? '65' : '75');
  executeSale(root, { id: incremental, command: 'run', readsStage: true });
  verifyWarehouse(
    'select order_id,net_amount::int from ' + schema + '.orders_incremental order by order_id',
    [
      ['101', discount ? '90' : '100'],
      ['102', '40'],
      ['103', '-25'],
      ['104', '0'],
    ]
  );
}

describe('Sales layers and macro revisions', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
  });
  it('protects the loaded CSV on failure and applies the same discount to both consumers', () => {
    const project = startExercise(root, [
      files.customers,
      files.macro,
      files.ephemeral,
      files.report,
      files.incremental,
    ]);
    executeSale(root, { id: customerDirectory, command: 'seed' });
    verifyWarehouse(
      'select customer_id,customer_name from ' +
        schema +
        '.customer_directory order by customer_id',
      [
        ['1', 'Ada'],
        ['2', 'Leo'],
        ['3', 'Sam'],
      ]
    );
    executeSale(root, { id: salesOrders, command: 'seed' });
    ordersLoaded();
    project.change(files.orders, (text) => text.replace('101,1,100', 'bad_id,1,100'));
    executeSale(root, { id: salesOrders, command: 'seed', fails: true });
    ordersLoaded();
    // Make order 101 the watermark for both incremental observations.
    project.change(files.orders, (text) => text.replace('2025-01-03', '2025-01-07'));
    executeSale(root, { id: salesOrders, command: 'seed' });
    ordersLoaded();
    observeBothModels(beforeModels, false);
    project.change(files.macro, (text) => text.replace('then {{ amount }}', 'then unknown_column'));
    executeSale(root, { id: report, command: 'run', readsStage: true, fails: true });
    published('75');
    project.change(files.macro, (text) =>
      text.replace(
        'then {{ amount }}',
        'then {{ amount }} - (case when {{ amount }} >= 100 then 10 else 0 end)'
      )
    );
    observeBothModels(() => published('75'), true);
    project.restore(files.macro);
    project.restore(files.orders);
    project.verify();
  });
});
