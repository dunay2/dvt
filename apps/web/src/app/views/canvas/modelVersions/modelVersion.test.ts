import { changedFields } from './modelVersionDiff';
/** Recover one model without rolling back unrelated project edits. */
import { expect, it } from 'vitest';
import { WorkspaceGraphAuthoringDraftSchema } from '@dvt/contracts';
import { readNativeVersion } from './modelVersion';
import { modelPath, projectPath, versionTargets } from './modelVersionTargets';

const scope = { tenantId: 'tenant', projectId: 'sales', environmentId: 'dev' };
const one = {
  id: 'one',
  name: 'Orders',
  role: 'transform',
  kind: 'transform',
  pluginId: 'dvt',
  status: 'idle',
  tags: [],
};
const flow = {
  canvas: { kind: 'graph', id: 'flow', title: 'Sales' },
  nodeIds: ['one', 'two', 'src'],
  nodePositions: { one: { x: 1, y: 2 }, two: { x: 4, y: 5 }, src: { x: 5, y: 2 } },
  nodes: [
    one,
    { ...one, id: 'two', name: 'Revenue' },
    { ...one, id: 'src', role: 'input', kind: 'dvt:source', name: 'Sales' },
  ],
  edges: [{ id: 'out', sourceId: 'one', targetId: 'two', relation: 'lineage' }],
};
const other = { ...flow, canvas: { ...flow.canvas, id: 'other', title: 'Other' } };
const draft = WorkspaceGraphAuthoringDraftSchema.parse({
  ...flow,
  activeCanvasId: 'flow',
  canvases: [flow, other],
});
const path = modelPath('flow', 'one');
const input = { id: 'in', sourceId: 'src', targetId: 'one', relation: 'lineage' };
const model = {
  version: 1,
  scope,
  canvasId: 'flow',
  node: { ...one, name: 'Old' },
  inputs: [input],
};
const read = (value: unknown, key = path): ReturnType<typeof readNativeVersion> =>
  readNativeVersion({ scope, draft, path: key, content: JSON.stringify(value) });

it.each([
  ['dvt:transform', 'dvt:transform'],
  ['transform', 'dvt:transform'],
  ['dvt:transform', 'transform'],
])('reopens a %s snapshot after a %s save under the same model path', (saved, current) => {
  const active = WorkspaceGraphAuthoringDraftSchema.parse({
    ...flow,
    nodes: [{ ...one, kind: current }, ...flow.nodes.slice(1)],
  });
  expect(versionTargets(active).map((target) => target.path)).toEqual([
    path,
    modelPath('flow', 'two'),
  ]);
  const node = { ...model.node, kind: saved };
  const content = JSON.stringify({ ...model, node });
  const next = readNativeVersion({ scope, draft: active, path, content }).draft;
  expect(next.nodes).toEqual([node, ...active.nodes.slice(1)]);
  expect(next.edges).toEqual([...active.edges, input]);
  expect(versionTargets(next).map((target) => target.path)).toEqual([
    path,
    modelPath('flow', 'two'),
  ]);
});

it('keeps outgoing edges, position and other models while mirroring the active Flow', () => {
  const next = read(model).draft;
  expect(next.nodes[0]?.name).toBe('Old');
  expect(next.nodes).toEqual(next.canvases?.[0]?.nodes);
  expect(next.nodePositions).toEqual(flow.nodePositions);
  expect(next.edges).toEqual([...flow.edges, input]);
  expect(next.canvases?.[1]).toEqual(draft.canvases?.[1]);
  expect(draft.nodes[0]?.name).toBe('Orders');
  expect(versionTargets(next).map((t) => t.path)).toContain(path);
});
it('does not replace the active Flow when reviewing another one', () => {
  const next = read({ ...model, canvasId: 'other' }, modelPath('other', 'one')).draft;
  expect(next.nodes).toEqual(draft.nodes);
  expect(next.canvases?.[1]?.nodes[0]?.name).toBe('Old');
});
it('rejects mismatched scope, model identity and dangling or unrelated inputs', () => {
  for (const bad of [
    { scope: { ...scope, environmentId: 'other' } },
    { node: { ...one, id: 'two' } },
    { node: { ...one, pluginId: 'other' } },
    { node: { ...one, role: 'input' } },
    { node: { ...one, kind: 'dvt:source' } },
    { node: { ...one, definitionId: 'other' } },
    { inputs: [{ ...input, sourceId: 'gone' }] },
    { inputs: [{ ...input, targetId: 'two' }] },
  ]) {
    expect(() => read({ ...model, ...bad })).toThrow();
  }
});
it('reads the complete project and rejects a separate layout collection or an older format', () => {
  const project = { version: 2, scope, revision: 'r1', draft };
  expect(() => read({ ...project, version: 1 }, projectPath)).toThrow();
  expect(read(project, projectPath).draft).toEqual(draft);
  expect(() => read({ ...project, views: { '../bad': 'data' } }, projectPath)).toThrow();
});

it('disambiguates identical display names with stable Git keys', () => {
  const rows = versionTargets({
    ...draft,
    canvases: undefined,
    nodes: [...draft.nodes, { ...draft.nodes[0]!, id: 'copy' }],
  });
  expect(new Set(rows.map((row) => row.label)).size).toBe(rows.length);
  expect(rows.map((row) => row.path)).toContain(path);
});

it('compares by field, preserving ordered inputs and separating removed values from null', () => {
  expect(changedFields({ a: 1, b: 2 }, { b: 2, a: 1 })).toEqual([]);
  expect(changedFields({ inputs: [1, 2], 'a/b': null }, { inputs: [2, 1] })).toEqual([
    { path: '/inputs/0', current: '1', incoming: '2' },
    { path: '/inputs/1', current: '2', incoming: '1' },
    { path: '/a~1b', current: 'null', incoming: '—' },
  ]);
});
