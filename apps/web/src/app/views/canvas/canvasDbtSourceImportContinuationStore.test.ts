// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest';

import type { DbtProjectFilesAuthorityBinding } from '../../ports/dbtProjectGraph';
import {
  CANVAS_DBT_SOURCE_IMPORT_CONTINUATION_STORAGE_KEY,
  resolveDbtSourceImportContinuation,
  useCanvasDbtSourceImportContinuationStore,
} from './canvasDbtSourceImportContinuationStore';

const AUTHORITY: DbtProjectFilesAuthorityBinding = {
  schemaVersion: 'canvas-authoring-authority-binding.v1',
  canvasId: 'analytics',
  authority: { kind: 'dbt-project-files', projectRoot: 'projects/analytics' },
};

const DECLARATIONS = [
  {
    uniqueId: 'source.analytics.raw.orders',
    filePath: 'models/sources.yml',
    sourceName: 'raw',
    tableName: 'orders',
    database: 'RAW',
    schema: 'ERP',
    identifier: 'ORDERS',
  },
] as const;

const scope = 'principal/tenant/sales/dev';
const store = useCanvasDbtSourceImportContinuationStore;

function current(
  binding = AUTHORITY,
  owner = scope
): ReturnType<typeof resolveDbtSourceImportContinuation> {
  return resolveDbtSourceImportContinuation(store.getState().pending, owner, binding);
}

async function reload(): Promise<void> {
  const key = CANVAS_DBT_SOURCE_IMPORT_CONTINUATION_STORAGE_KEY;
  const persisted = window.sessionStorage.getItem(key);
  expect(persisted).not.toBeNull();
  store.setState({ pending: null });
  window.sessionStorage.setItem(key, persisted!);
  await store.persist.rehydrate();
}

describe('Canvas dbt source import continuation store', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    store.setState({ pending: null });
    store.getState().enqueue(scope, AUTHORITY, DECLARATIONS);
  });

  it('offers unfinished declarations after a remount or reload, only to the same authority', async () => {
    await reload();
    expect(current({ ...AUTHORITY, canvasId: 'other' })).toBeUndefined();
    expect(
      current({ ...AUTHORITY, authority: { kind: 'dbt-project-files', projectRoot: 'another' } })
    ).toBeUndefined();
    expect(current(AUTHORITY, 'principal/tenant/sales/prod')).toBeUndefined();
    expect(current()).toMatchObject({
      autoOpen: true,
      initialSelection: { kind: 'dbt-source-binding', sourceTableDeclarations: DECLARATIONS },
    });
  });

  it('preserves an explicitly dismissed selection for a manual retry on reload', async () => {
    const before = current()!;
    store.getState().dismiss(before.initialSelection);
    await reload();
    const after = current()!;
    expect(after.autoOpen).toBe(false);
    expect(after.initialSelection).toEqual(before.initialSelection);
    store.getState().consume(after.initialSelection);
    await reload();
    expect(store.getState().pending).toBeNull();
  });

  it('rejects late callbacks after the same authority imports a fresh declaration set', () => {
    const earlier = current()!;
    store.getState().enqueue(scope, AUTHORITY, DECLARATIONS);
    store.getState().dismiss(earlier.initialSelection);
    store.getState().consume(earlier.initialSelection);
    expect(current()?.autoOpen).toBe(true);
    store.getState().enqueue(scope, AUTHORITY, []);
    expect(current()).toBeUndefined();
  });
});
