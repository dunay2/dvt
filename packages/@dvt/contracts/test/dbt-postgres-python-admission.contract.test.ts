/** Bound Python admission to a resource's native upstream lineage. */
import { describe, expect, it } from 'vitest';

import { postgresDbtPythonBlockers } from '../src/index.js';

const python = 'model.one.score';
const inline = 'model.one.inline';
const report = 'model.one.report';
const sql = 'model.two.score';
const testId = 'unit_test.one.report.totals';

function model(
  uniqueId: string,
  originalFilePath: string
): { uniqueId: string; resourceType: 'model'; originalFilePath: string } {
  return { uniqueId, resourceType: 'model' as const, originalFilePath };
}

function dependency(
  sourceUniqueId: string,
  targetUniqueId: string
): { sourceUniqueId: string; targetUniqueId: string; relation: 'dependency' } {
  return { sourceUniqueId, targetUniqueId, relation: 'dependency' as const };
}

const input = {
  adapterType: 'postgres',
  nodes: [
    model(sql, 'models/score.sql'),
    model(python, 'models/score.PY'),
    { ...model(inline, 'models/inline.sql'), materialized: 'ephemeral' },
    model(report, 'models/report.sql'),
    { uniqueId: testId, resourceType: 'unit_test' as const },
  ],
  edges: [
    { ...dependency(report, testId), relation: 'test_target' as const },
    dependency(inline, report),
    dependency(python, inline),
    dependency(sql, python),
  ],
};

describe('PostgreSQL dbt Python compatibility', () => {
  it('identifies the cause through ephemeral and test edges without blocking SQL ancestors', () => {
    const blocked = postgresDbtPythonBlockers(input);
    expect(blocked.size).toBe(4);
    for (const id of [python, inline, report, testId]) expect(blocked.get(id)).toBe(python);
    expect(blocked.has(sql)).toBe(false);
  });

  it('terminates on repeated and cyclic edges and preserves each native Python cause', () => {
    const nodes = [...input.nodes, model('other', 'models/other.py')];
    const edges = [...input.edges, dependency(report, python), dependency(python, 'other')];
    const blocked = postgresDbtPythonBlockers({ ...input, nodes, edges });
    expect(blocked.get(python)).toBe(python);
    expect(blocked.get('other')).toBe('other');
    expect(blocked.get(report)).toBe(python);
  });

  it('does not apply the PostgreSQL decision to another adapter or to SQL filenames', () => {
    expect(postgresDbtPythonBlockers({ ...input, adapterType: 'snowflake' }).size).toBe(0);
    const nodes = [model(python, 'models/score.py.sql')];
    expect(postgresDbtPythonBlockers({ ...input, nodes }).size).toBe(0);
  });
});
