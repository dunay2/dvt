/** Prove Git versions belong to one admitted workspace file. */
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import type {
  NativeRevision,
  WorkspaceFileVersionCommitResult,
} from '../../../src/application/ports/workspaceFileHistory.js';
import { LocalWorkspaceFileHistoryRepository } from '../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileHistoryRepository.js';
import { LocalWorkspaceFileRepository } from '../../../src/infrastructure/workspaceFiles/LocalWorkspaceFileRepository.js';

const scope = { tenantId: 'tenant', projectId: 'operations', environmentId: 'dev' };
const file = 'operations/tarea.task.sql';
let root: string;
let files: LocalWorkspaceFileRepository;
let history: LocalWorkspaceFileHistoryRepository;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'dvt-operation-versions-'));
  files = new LocalWorkspaceFileRepository({ root });
  history = new LocalWorkspaceFileHistoryRepository({ root, maxEntries: 1 });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

it('records real Git snapshots, pages older commits and replays an unchanged version', async () => {
  expect(await history.listFileHistory(scope, file)).toEqual([]);
  await files.saveFileContent(scope, {
    path: file,
    content: 'select 1;',
    expectedRevision: { kind: 'absent' },
  });
  const original = await files.getFileContent(scope, file);
  const commit = (
    expectedContentSha256: string,
    message?: string
  ): Promise<WorkspaceFileVersionCommitResult> =>
    history.commitFileVersion(scope, {
      path: file,
      expectedContentSha256,
      author: 'editor',
      ...(message === undefined ? {} : { message }),
    });
  const first = await commit(original.contentSha256, 'Ajustar ventas – región');
  expect(await commit(original.contentSha256, 'Mensaje posterior')).toEqual({
    ...first,
    deduplicated: true,
  });

  await files.saveFileContent(scope, {
    path: file,
    content: 'select 2;',
    expectedRevision: { kind: 'content_sha256', value: original.contentSha256 },
  });
  expect(await commit(original.contentSha256)).toEqual({ kind: 'conflict' });
  const current = await files.getFileContent(scope, file);
  const second = await commit(current.contentSha256);
  if (first.kind !== 'committed' || second.kind !== 'committed')
    throw new Error('Missing Git commit');

  expect(await history.listFileHistory(scope, file)).toMatchObject([
    { commitSha: second.commitSha, subject: 'Save tarea.task.sql' },
  ]);
  expect(await history.listFileHistory(scope, file, second.commitSha)).toMatchObject([
    { commitSha: first.commitSha, subject: 'Ajustar ventas – región', authorName: 'editor' },
  ]);
  expect(await history.getFileVersionContent(scope, file, first.commitSha)).toBe('select 1;');
  expect(
    await history.getFileVersionContent(scope, 'operations/other.task.sql', first.commitSha)
  ).toBeNull();
  expect(
    await history.getFileVersionContent({ ...scope, projectId: 'other' }, file, first.commitSha)
  ).toBeNull();
});

it.each([
  'views/Ventas.flow.json',
  'raven/flows/sales.flow.json',
  'views/unsafe.json',
  'views/sales/north.flow.json',
  'other/sales.flow.json',
  'views/.flow.json',
  'views/CON.flow.json',
  'views/Cafe\u0301.flow.json',
  'views/Sales .flow.json',
  'views/../sales.flow.json',
])('rejects noncanonical version paths %s', async (path) => {
  await expect(async () =>
    history.commitFileVersion(scope, {
      path,
      expectedContentSha256: '0'.repeat(64),
      author: 'editor',
    })
  ).rejects.toThrow('Workspace path is invalid');
});

const project = 'raven/project.json';
const hash = (value: string): string => createHash('sha256').update(value).digest('hex');
const flow = 'raven/flows/' + hash('flow') + '.flow.json';
const model = 'raven/models/' + hash(JSON.stringify(['flow', 'one'])) + '.model.json';
function record(name: string, kind = 'transform'): NativeRevision {
  const node = {
    id: 'one',
    name,
    role: 'transform',
    kind,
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
function commitNative(
  file: string,
  name: string,
  kind = 'transform'
): ReturnType<typeof history.commitFileVersion> {
  return history.commitFileVersion(scope, {
    path: file,
    author: 'qa',
    expectedContentSha256: hash(name),
    readNative: () => Promise.resolve(record(name, kind)),
    message: 'Versión ' + name,
  });
}
it('versions a worksheet model directly and keeps its path in a project checkpoint', async () => {
  const first = await commitNative(model, 'worksheet', 'dvt:transform');
  if (first.kind !== 'committed') throw new Error('Missing worksheet model');
  const second = await commitNative(project, 'edited', 'dvt:transform');
  if (second.kind !== 'committed') throw new Error('Missing checkpoint');
  for (const [revision, name] of [
    [first.commitSha, 'worksheet'],
    [second.commitSha, 'edited'],
  ] as const) {
    const saved = await history.getFileVersionContent(scope, model, revision);
    expect(JSON.parse(saved!)).toMatchObject({
      node: { id: 'one', name, kind: 'dvt:transform' },
      inputs: [{ sourceId: 'src', targetId: 'one' }],
    });
  }
});
it('commits only the requested Flow with a complete graph, layout and stable identity across renames', async () => {
  const base = record('ventas');
  const layout = {
    viewport: { x: 3, y: -5, zoom: 0.6 },
    compact: true,
    files: false,
    settings: {
      palette: '#224466',
      gridColor: '#020304',
      gridSize: 16,
      gridVisible: true,
      snap: false,
      impact: false,
      columns: false,
    },
  } as const;
  const canvas = { ...base.draft.canvas, id: 'flow', title: 'Ventas', layout };
  const next = { ...base.draft, canvas };
  const other = { ...next, canvas: { ...canvas, id: 'second', title: 'Costs' } };
  const draft = { ...other, activeCanvasId: 'second', canvases: [next, other] };
  const result = await history.commitFileVersion(scope, {
    path: flow,
    author: 'owner',
    message: 'Cierre mensual',
    expectedContentSha256: hash(base.revision),
    readNative: () => Promise.resolve({ ...base, draft }),
  });
  if (result.kind !== 'committed') throw new Error('Missing Flow commit');
  const saved = await history.getFileVersionContent(scope, flow, result.commitSha);
  expect(JSON.parse(saved!)).toEqual({ version: 1, scope, flow: next });
  expect(await history.listFileHistory(scope, project)).toEqual([]);
  expect(await history.listFileHistory(scope, model)).toEqual([]);
  const renamed = await commitNative(flow, 'ventas dos');
  if (renamed.kind !== 'committed') throw new Error('Missing renamed Flow commit');
  expect(await history.listFileHistory(scope, flow)).toMatchObject([
    { commitSha: renamed.commitSha },
  ]);
  expect(await history.listFileHistory(scope, flow, renamed.commitSha)).toMatchObject([
    { commitSha: result.commitSha, subject: 'Cierre mensual' },
  ]);
  expect(await history.getFileVersionContent(scope, flow, result.commitSha)).toBe(saved);
  expect(
    await history.getFileVersionContent({ ...scope, environmentId: 'prod' }, flow, result.commitSha)
  ).toBeNull();
  await expect(commitNative('raven/flows/' + hash('unknown') + '.flow.json', 'x')).rejects.toThrow(
    'Workspace path is invalid'
  );
});

it('pins complete Flows and native models together and only changes the selected model later', async () => {
  const first = await commitNative(project, 'ventas');
  if (first.kind !== 'committed') throw new Error('Missing checkpoint');
  expect(await history.listFileHistory(scope, model)).toMatchObject([
    { commitSha: first.commitSha },
  ]);
  const snapshot = JSON.parse(
    (await history.getFileVersionContent(scope, project, first.commitSha))!
  );
  expect(snapshot).not.toHaveProperty('views');
  expect(
    JSON.parse((await history.getFileVersionContent(scope, flow, first.commitSha))!)
  ).toMatchObject({
    scope,
    flow: record('ventas').draft,
  });
  expect(snapshot.draft.nodes).toHaveLength(2);
  expect(await commitNative(project, 'ventas')).toMatchObject({ ...first, deduplicated: true });
  const second = await commitNative(model, 'neto');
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
  await expect(
    commitNative('raven/models/' + hash('unknown') + '.model.json', 'old')
  ).rejects.toThrow();
  const sourceAsModel = 'raven/models/' + hash(JSON.stringify(['flow', 'src'])) + '.model.json';
  await expect(commitNative(sourceAsModel, 'old')).rejects.toThrow('Workspace path is invalid');
  expect(await history.listFileHistory(scope, project)).toEqual([]);
});
