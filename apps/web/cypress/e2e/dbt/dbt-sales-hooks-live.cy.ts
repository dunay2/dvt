/** Observe the session setting, native statistics and post-hook rollback in PostgreSQL. */
import { executeSale, salesOrders } from '../../support/dbtFileProjection/salesExecution';
import { exerciseSchema, startExercise } from '../../support/dbtFileProjection/salesProject';
import { salesFiles as files } from '../../support/dbtFileProjection/salesTemplates';
import { verifyWarehouse } from '../../support/dbtFileProjection/verifyWarehouse';
import { hasLiveProtectedRuntimeEnv } from '../../support/liveProtectedRuntime';

const root = 'sales_controls';
const schema = exerciseSchema(root);
const control = 'model.raven_sales.order_controls';

function exposeTimeout(source: string, seconds: number): string {
  return source
    .replace("= '5s'", "= '" + seconds + "s'")
    .replace(
      'count(*) as order_count',
      "current_setting('lock_timeout') as applied_timeout, count(*) as order_count"
    );
}

function controls(timeout: string): void {
  verifyWarehouse(
    'select customer_id,order_count,applied_timeout from ' +
      schema +
      '.order_controls order by customer_id',
    [
      ['1', '2', timeout],
      ['2', '1', timeout],
      ['3', '1', timeout],
    ]
  );
  verifyWarehouse(
    "select attname from pg_catalog.pg_stats where schemaname='" +
      schema +
      "' and tablename='order_controls' order by attname",
    [['applied_timeout'], ['customer_id'], ['last_order_change'], ['order_count']]
  );
}

describe('Sales pre-hook and post-hook', () => {
  before(function () {
    if (!hasLiveProtectedRuntimeEnv()) this.skip();
  });
  it('keeps the previous relation if the final ANALYZE cannot complete', () => {
    const project = startExercise(root, [files.hooks]);
    executeSale(root, { id: salesOrders, command: 'seed' });
    project.change(files.hooks, (text) => exposeTimeout(text, 5));
    executeSale(root, { id: control, command: 'run', readsStage: true });
    controls('5s');
    project.change(files.hooks, (text) =>
      exposeTimeout(text, 8).replace('analyze {{ this }}', 'analyze {{ this }} (missing_dimension)')
    );
    executeSale(root, { id: control, command: 'run', readsStage: true, fails: true });
    controls('5s');
    project.change(files.hooks, (text) => exposeTimeout(text, 8));
    executeSale(root, {
      id: control,
      command: 'run',
      readsStage: true,
      beforeStart: () => controls('5s'),
    });
    controls('8s');
    project.restore(files.hooks);
    project.verify();
  });
});
