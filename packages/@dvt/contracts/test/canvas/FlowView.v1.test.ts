/** Verify the standalone named view boundary without graph or Git dependencies. */
import { describe, expect, it } from 'vitest';

import { flowViewName, flowViewPath, readFlowView } from '../../src/contracts/canvas/index.js';

const scope = { tenantId: 'company', projectId: 'orders', environmentId: 'dev' };
const point = { x: 13, y: -4 };
const pos = { ...point, id: 'm1' };
const view = {
  scope,
  version: 1,
  canvasId: 'sales',
  viewport: { ...point, zoom: 0.1 },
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
  positions: [pos],
};
const original = JSON.stringify(view);
describe('Named Flow view contract', () => {
  it('creates one canonical path and recognizes only that exact spelling', () => {
    const path = 'views/Índice de ventas.flow.json';
    expect(flowViewPath(' I\u0301ndice de ventas ')).toBe(path);
    expect(flowViewName(path)).toBe('Índice de ventas');
    expect(flowViewName(path.normalize('NFD'))).toBeNull();
    expect(flowViewName('views/ Índice de ventas.flow.json')).toBeNull();
  });
  it.each(['', '../a', 'path/key', 'CON', 'nul', 'lPt2', 'com9', 'a.b', 'a%20', 'a'.repeat(81)])(
    'rejects disallowed names in both directions (%s)',
    (name) => {
      expect(flowViewPath(name)).toBeNull();
      expect(flowViewName('views/' + name + '.flow.json')).toBeNull();
    }
  );
  it('accepts a view only within the recorded scope', () => {
    expect(readFlowView(original, scope)).toEqual(view);
    for (const key of Object.keys(scope)) {
      expect(() => readFlowView(original, { ...scope, [key]: 'other' })).toThrow();
    }
  });
  it.each([
    { positions: [pos, pos] },
    { positions: [{ ...pos, data: 'secret' }] },
    { version: 2 },
    { settings: { ...view.settings, palette: 'bad' } },
    { viewport: { ...point, zoom: 0.09 } },
    { viewport: { ...point, zoom: 2.01 } },
    { sql: 'SELECT 1' },
  ])('refuses malformed presentation data %j', (change) => {
    expect(() => readFlowView(JSON.stringify({ ...view, ...change }), scope)).toThrow();
  });
});
