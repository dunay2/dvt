/** Native model paths and project checkpoints share one real Git tree. */
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { LocalWorkspaceFileHistoryRepository } from '../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileHistoryRepository.js';
import { LocalWorkspaceFileRepository } from '../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileRepository.js';

const scope = { tenantId: 'tenant', projectId: 'sales', environmentId: 'dev' };
const project = 'raven/project.json';
const view = 'views/Ventas Canarias.flow.json';
const hash = (value: string): string => createHash('sha256').update(value).digest('hex');
const model = 'raven/models/' + hash(JSON.stringify(['flow', 'one'])) + '.model.json';
let root: string;
let history: LocalWorkspaceFileHistoryRepository;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'raven-flow-versions-'));
  history = new LocalWorkspaceFileHistoryRepository({ root, maxEntries: 1 });
});
afterEach(async () => rm(root, { recursive: true, force: true }));

function record(
  name: string
): import('../../../src/application/ports/workspaceFileHistory.js').NativeRevision {
  const node = {
    id: 'one',
    name,
    role: 'transform',
    kind: 'transform',
    pluginId: 'dvt',
    status: 'idle',
    tags: [],
  } as const;
  const source = { ...node, id: 'src', role: 'input' as const, kind: 'dvt:source', name: 'sales' };
  const draft = {
    canvas: { kind: 'graph', id: 'flow', title: 'Sales' },
    nodeIds: ['one', 'src'],
    nodePositions: { one: { x: 0, y: 1 }, src: { x: 0, y: 2 } },
    nodes: [
      { ...node, tags: [] },
      { ...source, tags: [] },
    ],
    edges: [{ id: 'e', sourceId: 'src', targetId: 'one', relation: 'lineage' as const }],
  };
  return { revision: name, draft, scope };
}
function commit(file: string, name: string): ReturnType<typeof history.commitFileVersion> {
  return history.commitFileVersion(scope, {
    path: file,
    author: 'qa',
    expectedContentSha256: hash(name),
    readNative: () => Promise.resolve(record(name)),
    message: 'Versión ' + name,
  });
}
it('pins the project, views and native models together and only changes the selected model later', async () => {
  await new LocalWorkspaceFileRepository({ root }).saveFileContent(scope, {
    path: view,
    content: '{"format":"saved"}',
    expectedRevision: { kind: 'absent' },
  });
  const first = await commit(project, 'ventas');
  if (first.kind !== 'committed') throw new Error('Missing checkpoint');
  expect(await history.listFileHistory(scope, model)).toMatchObject([
    { commitSha: first.commitSha },
  ]);
  const snapshot = JSON.parse(
    (await history.getFileVersionContent(scope, project, first.commitSha))!
  );
  expect(snapshot.views[view]).toBe('{"format":"saved"}');
  expect(snapshot.draft.nodes).toHaveLength(2);
  expect(await commit(project, 'ventas')).toMatchObject({ ...first, deduplicated: true });
  const second = await commit(model, 'neto');
  if (second.kind !== 'committed') throw new Error('Missing model');
  expect(await history.listFileHistory(scope, project)).toMatchObject([
    { commitSha: first.commitSha },
  ]);
  expect(await history.listFileHistory(scope, model, second.commitSha)).toMatchObject([
    { commitSha: first.commitSha },
  ]);
  const saved = JSON.parse((await history.getFileVersionContent(scope, model, second.commitSha))!);
  expect(saved.node.name).toBe('neto');
  expect(saved.inputs).toMatchObject([{ sourceId: 'src' }]);
  expect(
    await history.getFileVersionContent(
      { ...scope, environmentId: 'prod' },
      model,
      second.commitSha
    )
  ).toBeNull();
});
it('rejects invented paths, unrelated scopes and stale graph revisions', async () => {
  const input = { path: project, author: 'a', expectedContentSha256: hash('old') };
  await expect(history.commitFileVersion(scope, input)).rejects.toThrow();
  expect(
    await history.commitFileVersion(scope, {
      ...input,
      readNative: () => Promise.resolve(record('new')),
    })
  ).toEqual({ kind: 'conflict' });
  await expect(
    history.commitFileVersion(
      { ...scope, projectId: 'other' },
      { ...input, readNative: () => Promise.resolve(record('old')) }
    )
  ).rejects.toThrow();
  await expect(commit('raven/models/' + hash('unknown') + '.model.json', 'old')).rejects.toThrow();
  expect(await history.listFileHistory(scope, project)).toEqual([]);
});
