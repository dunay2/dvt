/** Recover one model without rolling back unrelated project edits. */
import { expect, it } from 'vitest';
import { WorkspaceGraphAuthoringDraftSchema } from '@dvt/contracts';
import { readNativeVersion, modelPath, projectPath, versionTargets } from './modelVersion';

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
    { node: { ...one, definitionId: 'other' } },
    { inputs: [{ ...input, sourceId: 'gone' }] },
    { inputs: [{ ...input, targetId: 'two' }] },
  ]) {
    expect(() => read({ ...model, ...bad })).toThrow();
  }
});
it('reads the complete project and rejects paths outside the views folder', () => {
  const project = { version: 1, scope, revision: 'r1', draft, views: {} };
  expect(read(project, projectPath).draft).toEqual(draft);
  expect(() => read({ ...project, views: { '../bad': 'data' } }, projectPath)).toThrow();
});
