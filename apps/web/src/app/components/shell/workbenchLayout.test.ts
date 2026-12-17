import { describe, expect, it } from 'vitest';
import { parseWorkbenchLayout, workbenchLayoutKey } from './workbenchLayout';

describe('workbench document layout', () => {
  it('only reads geometry and refuses malformed or unsafe proportions', () => {
    const encoded = JSON.stringify({ split: true, left: 36.5, sql: 'secret', rows: [1] });
    expect(parseWorkbenchLayout(encoded)).toEqual({ split: true, left: 36.5 });
    for (const value of [
      null,
      'bad',
      'null',
      '{}',
      '{"split":true,"left":1}',
      '{"split":true,"left":90}',
      '{"split":1,"left":50}',
    ]) {
      expect(parseWorkbenchLayout(value)).toEqual({ split: false, left: 50 });
    }
  });

  it('isolates principals, organizations, projects and environments', () => {
    const base = ['a', 'b', 'c', 'd'];
    const keys = base.map((_, i) =>
      workbenchLayoutKey(base.map((v, j) => (i === j ? 'changed' : v)))
    );
    expect(new Set([...keys, workbenchLayoutKey(base)]).size).toBe(5);
    expect(workbenchLayoutKey([null, 'b', 'c', 'd'])).toBeNull();
    expect(workbenchLayoutKey(['a', 'b', '', 'd'])).toBeNull();
  });
});
