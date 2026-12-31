import { describe, expect, it } from 'vitest';

import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import { buildDbtTestAuthoringFieldsModel } from './dbtTestAuthoringFieldsModel';

const testNode: CanonicalNode = {
  id: 'dbt-test-1',
  name: 'Orders key required',
  pluginId: 'dbt',
  kind: 'dbt:test',
  role: 'check',
  status: 'idle',
  tags: [],
};

const modelNode: CanonicalNode = {
  id: 'dbt-model-1',
  name: 'Orders Model',
  pluginId: 'dvt',
  kind: 'dvt:transform',
  role: 'transform',
  status: 'idle',
  tags: [],
  metadata: {
    dbt: { packageName: 'analytics', materialized: 'view' },
    columns: [
      { name: 'order_id', type: 'bigint' },
      { name: 'amount', type: 'numeric' },
    ],
  },
};

const edge: CanonicalEdge = {
  id: 'edge-model-test',
  sourceId: modelNode.id,
  targetId: testNode.id,
  relation: 'validation',
};

describe('DBT test authoring fields model', () => {
  it.each(['consumption', 'metric', 'custom'] as const)(
    'does not use a %s edge to infer the target of a dbt test',
    (relation) => {
      const result = buildDbtTestAuthoringFieldsModel({
        node: testNode,
        nodes: [modelNode, testNode],
        edges: [{ ...edge, relation }],
        targetModelId: '',
      });
      expect(result).toEqual({ targetOptions: [], selectedTargetModelId: '', columnOptions: [] });
    }
  );

  it('offers the same model once through authored lineage and validation links', () => {
    const args = { node: testNode, nodes: [modelNode, testNode], targetModelId: '' };
    const lineage = { ...edge, relation: 'lineage' as const, id: 'authored' };
    const expected = buildDbtTestAuthoringFieldsModel({ ...args, edges: [edge] });
    expect(expected.selectedTargetModelId).toBe(modelNode.id);
    expect(buildDbtTestAuthoringFieldsModel({ ...args, edges: [lineage] })).toEqual(expected);
    expect(buildDbtTestAuthoringFieldsModel({ ...args, edges: [lineage, edge] })).toEqual(expected);
  });
  it.each(['', 'disconnected'])(
    'requires a decision for repeated model titles with target "%s"',
    (targetModelId) => {
      const alt = { ...modelNode, id: 'dbt-model-2' };
      const args = {
        node: testNode,
        nodes: [alt, modelNode, testNode],
        edges: [edge, { ...edge, id: 'alt-test', sourceId: alt.id }],
        targetModelId,
      };
      expect(buildDbtTestAuthoringFieldsModel(args)).toEqual({
        targetOptions: [
          { value: modelNode.id, label: 'Orders Model · #el-1' },
          { value: alt.id, label: 'Orders Model · #el-2' },
        ],
        selectedTargetModelId: '',
        columnOptions: [],
      });
      expect(
        buildDbtTestAuthoringFieldsModel({ ...args, targetModelId: alt.id }).selectedTargetModelId
      ).toBe(alt.id);
    }
  );

  it('does not silently replace a disconnected explicit test target', () => {
    const result = buildDbtTestAuthoringFieldsModel({
      node: testNode,
      nodes: [modelNode, testNode],
      edges: [edge],
      targetModelId: 'old-model',
    });
    expect(result.selectedTargetModelId).toBe('');
    expect(result.columnOptions).toEqual([]);
  });

  it('projects only connected DBT models and their declared columns', () => {
    expect(
      buildDbtTestAuthoringFieldsModel({
        node: testNode,
        nodes: [modelNode, testNode],
        edges: [edge],
        targetModelId: '',
      })
    ).toEqual({
      targetOptions: [{ value: modelNode.id, label: modelNode.name }],
      selectedTargetModelId: modelNode.id,
      columnOptions: ['order_id', 'amount'],
    });
  });

  it('offers the effective columns projected by a connected generated model', () => {
    const sourceNode: CanonicalNode = {
      id: 'dbt-source-orders',
      name: 'Raw orders',
      pluginId: 'dvt',
      kind: 'dvt:source',
      role: 'input',
      status: 'idle',
      tags: [],
      metadata: {
        dbt: { packageName: 'analytics', sourceName: 'raw' },
        columns: [{ name: 'order_id', type: 'bigint' }],
      },
    };
    const generatedModel = {
      ...modelNode,
      metadata: { dbt: { packageName: 'analytics', materialized: 'view' } },
    };
    const sourceEdge: CanonicalEdge = {
      id: 'edge-source-model',
      sourceId: sourceNode.id,
      targetId: generatedModel.id,
      relation: 'lineage',
    };

    expect(
      buildDbtTestAuthoringFieldsModel({
        node: testNode,
        nodes: [sourceNode, generatedModel, testNode],
        edges: [sourceEdge, edge],
        targetModelId: generatedModel.id,
      }).columnOptions
    ).toEqual(['order_id']);
  });

  it('does not present unrelated or non-model nodes as test targets', () => {
    expect(
      buildDbtTestAuthoringFieldsModel({
        node: testNode,
        nodes: [{ ...modelNode, kind: 'dvt:source', role: 'input' }, testNode],
        edges: [edge],
        targetModelId: '',
      })
    ).toEqual({
      targetOptions: [],
      selectedTargetModelId: '',
      columnOptions: [],
    });
  });
});
