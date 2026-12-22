/** One portable revision is bound to the exact workspace and stable Flow identity. */
import { describe, expect, it } from 'vitest';

import {
  FlowDocumentV1Schema,
  nativeFlowPath,
  isNativeFlowPath,
  readFlowDocument,
} from '../../src/contracts/canvas/index.js';
import { WorkspaceGraphAuthoringDraftSchema } from '../../src/contracts/planner/WorkspaceGraphAuthoringDraft.v1.js';

const scope = { tenantId: 'company', projectId: 'orders', environmentId: 'dev' };
const layout = {
  viewport: { x: 13, y: -4, zoom: 0.1 },
  compact: true,
  files: false,
  settings: {
    palette: '#110000',
    gridColor: '#112233',
    gridSize: 20,
    gridVisible: true,
    snap: false,
    impact: true,
    columns: false,
  },
};
const node = {
  id: 'm1',
  name: 'Orders',
  role: 'transform',
  kind: 'transform',
  pluginId: 'dvt',
  status: 'idle',
  tags: [],
};
const flow = {
  canvas: { id: 'sales', title: 'Ventas', kind: 'graph', layout },
  nodeIds: ['m1'],
  nodePositions: { m1: { x: 1, y: 2 } },
  nodes: [node],
  edges: [],
};
const archive = { version: 1, scope, flow };
const original = JSON.stringify(archive);
describe('Native Flow revision', () => {
  it('uses a stable flat Git path and checks the scope and identity of the complete document', () => {
    const path = nativeFlowPath('sales');
    expect(path).toMatch(/^raven\/flows\/[a-f0-9]{64}\.flow\.json$/);
    expect(isNativeFlowPath(path)).toBe(true);
    expect(isNativeFlowPath(path + '\n')).toBe(false);
    expect(isNativeFlowPath('views/Ventas.flow.json')).toBe(false);
    expect(isNativeFlowPath(path.toUpperCase())).toBe(false);
    expect(readFlowDocument(original, scope, path)).toEqual(flow);
    expect(() => readFlowDocument(original, scope, nativeFlowPath('other'))).toThrow();
    for (const key of Object.keys(scope)) {
      expect(() => readFlowDocument(original, { ...scope, [key]: 'other' }, path)).toThrow();
    }
  });
  it('rejects a layout detached from a different active document', () => {
    const draft = { ...flow, activeCanvasId: 'sales', canvases: [flow] };
    expect(WorkspaceGraphAuthoringDraftSchema.parse(draft)).toEqual(draft);
    const changed = { ...flow.canvas, layout: { ...layout, compact: false } };
    expect(
      WorkspaceGraphAuthoringDraftSchema.safeParse({ ...draft, canvas: changed }).success
    ).toBe(false);
  });
  it.each([
    { nodePositions: {} },
    { nodes: [] },
    { nodeIds: ['m1', 'm1'] },
    { edges: [{ id: 'e', sourceId: 'm1', targetId: 'missing', relation: 'lineage' }] },
    { canvas: { ...flow.canvas, layout: { ...layout, viewport: { x: 1, y: 2, zoom: 0 } } } },
    {
      canvas: {
        ...flow.canvas,
        layout: { ...layout, settings: { ...layout.settings, gridSize: 999 } },
      },
    },
    {
      canvas: {
        ...flow.canvas,
        layout: { ...layout, settings: { ...layout.settings, palette: 'not-a-color' } },
      },
    },
    { canvas: { ...flow.canvas, layout: { ...layout, positions: [] } } },
    { canvases: [] },
  ])('rejects malformed or partial documents %#', (change) => {
    expect(
      FlowDocumentV1Schema.safeParse({ ...archive, flow: { ...flow, ...change } }).success
    ).toBe(false);
  });
});
