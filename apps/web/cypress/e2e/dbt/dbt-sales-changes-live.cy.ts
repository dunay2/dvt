/** Check an incremental watermark and timestamp history against the same physical orders. */
import { executeSale, salesOrders } from '../../support/dbtFileProjection/salesExecution';
import { exerciseSchema, startExercise } from '../../support/dbtFileProjection/salesProject';
import { salesFiles as files } from '../../support/dbtFileProjection/salesTemplates';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import { hasLiveProtectedRuntimeEnv } from '../../support/liveProtectedRuntime';

const root = 'sales_history';
const schema = exerciseSchema(root);
const snapshot = 'snapshot.raven_sales.orders_history';
const incremental = 'model.raven_sales.orders_incremental';

function current(changed: boolean): void {
  verifyWarehouse(
    'select order_id, net_amount::int, updated_at::date::text from ' +
      schema +
      '.orders_incremental order by order_id',
    [
      ['101', changed ? '110' : '100', changed ? '2025-01-08' : '2025-01-03'],
      ['102', '40', '2025-01-04'],
      ['103', '-25', '2025-01-05'],
      ['104', '0', '2025-01-06'],
    ]
  );
}

function versions(changed: boolean): void {
  const records = [
    ['101', '100', '2025-01-03', changed ? '2025-01-08' : null],
    ['102', '40', '2025-01-04', null],
    ['103', '25', '2025-01-05', null],
    ['104', '80', '2025-01-06', null],
  ];
  if (changed) records.splice(1, 0, ['101', '110', '2025-01-08', null]);
  verifyWarehouse(
    'select order_id, amount::int, dbt_valid_from::date::text, dbt_valid_to::date::text from ' +
      schema +
      '.orders_history order by order_id,dbt_valid_from',
    records
  );
}

function capture(changed: boolean): void {
  executeSale(root, { id: incremental, command: 'run', readsStage: true });
  current(changed);
  executeSale(root, { id: snapshot, command: 'snapshot', readsStage: true });
  versions(changed);
}

describe('Sales history and incremental processing', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
  });
  it('closes one previous version, keeps the prior state on failure and repeats without duplicates', () => {
    const project = startExercise(root, [files.macro, files.incremental, files.history]);
    executeSale(root, { id: salesOrders, command: 'seed' });
    capture(false);

    project.change(files.orders, (text) =>
      text.replace('100,paid,2025-01-03', '110,paid,2025-01-08')
    );
    executeSale(root, { id: salesOrders, command: 'seed' });
    current(false);
    versions(false);
    project.change(files.incremental, (text) =>
      text.replace('as net_amount', '+ missing_fee as net_amount')
    );
    executeSale(root, { id: incremental, command: 'run', readsStage: true, fails: true });
    current(false);
    project.restore(files.incremental);
    project.change(files.history, (text) =>
      text.replace('updated_at: updated_at', 'updated_at: missing_timestamp')
    );
    executeSale(root, { id: snapshot, command: 'snapshot', readsStage: true, fails: true });
    versions(false);
    project.restore(files.history);

    capture(true);
    capture(true);
    project.restore(files.orders);
    project.verify();
  });
});
