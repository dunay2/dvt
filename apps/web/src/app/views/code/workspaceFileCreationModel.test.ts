/** The creation path and the receipt state have independent failure modes. */
import { expect, it } from 'vitest';
import { resolveFileCreationFolder, resolveFileCreationPath } from './workspaceFileCreationPath';
import { transitionFileCreation, type FileCreationState } from './workspaceFileCreationModel';

const draft = { path: 'models/orders.sql', content: 'select 1' };
const saving: FileCreationState = { kind: 'saving', draft };
const published: FileCreationState = { kind: 'published', draft, path: 'demo/models/orders.sql' };

it.each([
  ['', 'models', 'models/', 'models/orders.sql'],
  ['.', 'models/', 'models/', 'models/orders.sql'],
  ['demo/', 'demo/models', 'models/', 'demo/models/orders.sql'],
  ['demo', 'demo', '', 'demo/orders.sql'],
  ['demo', 'demonstration/models', '', 'demo/orders.sql'],
  ['demo\\sales', 'demo/sales/models', 'models/', 'demo/sales/models/orders.sql'],
])('prefills %s from %s before applying the root once', (root, dir, folder, path) => {
  expect(resolveFileCreationFolder(root, dir)).toBe(folder);
  expect(resolveFileCreationPath(root, folder + 'orders.sql')).toBe(path);
});

it.each([
  '../escape.sql',
  './orders.sql',
  '',
  '/root.sql',
  'a//file.sql',
  'file:stream.sql',
  'a%20.sql',
  'a\t.sql',
])('rejects a malformed publication path %j', (path) => {
  expect(resolveFileCreationPath('demo', path)).toBeNull();
});

it('can retry observation but cannot write again after publication', () => {
  const failed = transitionFileCreation(published, { type: 'refreshFailed' });
  expect(transitionFileCreation(failed, { type: 'save' })).toBe(failed);
  const retry = transitionFileCreation(failed, { type: 'refresh' });
  expect(retry).toEqual(published);
  expect(transitionFileCreation(retry, { type: 'close' })).toBe(retry);
  expect(transitionFileCreation(retry, { type: 'observed' })).toEqual({ kind: 'closed' });
});

it('ignores a late receipt or edit after an unconfirmed save', () => {
  expect(transitionFileCreation(saving, { type: 'close' })).toBe(saving);
  const blocked = transitionFileCreation(saving, { type: 'unconfirmed' });
  expect(blocked.kind).toBe('unconfirmed');
  expect(transitionFileCreation(blocked, { type: 'publish', path: draft.path })).toBe(blocked);
  expect(transitionFileCreation(blocked, { type: 'edit', field: 'path', value: 'new.sql' })).toBe(
    blocked
  );
  expect(transitionFileCreation(blocked, { type: 'close' })).toEqual({ kind: 'closed' });
});
