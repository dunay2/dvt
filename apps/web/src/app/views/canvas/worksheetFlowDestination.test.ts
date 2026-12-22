/** Scoped worksheet links cannot silently choose a different workspace or authority. */
import { expect, it } from 'vitest';
import { readWorksheetDestination } from './worksheetFlowDestination';

const scope = { tenantId: 'tenant', projectId: 'sales', environmentId: 'dev' };
const destination =
  'fromWorksheet=1&canvasId=b&model=orders&tenant=tenant&project=sales&environment=dev';
const read = (value: string): ReturnType<typeof readWorksheetDestination> =>
  readWorksheetDestination(new URLSearchParams(value), scope);

it('reads an exact draft Flow and model', () => {
  expect(read(destination)).toEqual({ canvasId: 'b', modelId: 'orders' });
});
it('requires an explicit Flow-only request when navigating directly from SQL', () => {
  const params = new URLSearchParams(destination);
  params.set('open', 'flow');
  expect(read(params.toString())).toBeNull();
  params.delete('model');
  expect(read(params.toString())).toEqual({ canvasId: 'b', modelId: null });
  params.set('open', 'model');
  expect(read(params.toString())).toBeNull();
});

it.each(['tenant', 'project', 'environment', 'model', 'canvasId', 'fromWorksheet'])(
  'rejects missing, blank or ambiguous %s',
  (key) => {
    const params = new URLSearchParams(destination);
    params.append(key, params.get(key)!);
    expect(read(params.toString())).toBeNull();
    params.set(key, ' ');
    expect(read(params.toString())).toBeNull();
    params.delete(key);
    expect(read(params.toString())).toBeNull();
  }
);
it.each(['fromRun=x', 'authority=dbt-project-files'])('rejects mixed authority %s', (extra) => {
  expect(read(destination + '&' + extra)).toBeNull();
});
it.each(['tenant', 'project', 'environment', 'fromWorksheet'])('rejects a foreign %s', (key) => {
  const params = new URLSearchParams(destination);
  params.set(key, 'elsewhere');
  expect(read(params.toString())).toBeNull();
});
