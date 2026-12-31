import { describe, expect, it } from 'vitest';

import { resolveDbtModelConnectedOrigin } from './canvasDbtRelationCatalog';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  applyDbtNodeAuthoringMetadata,
  createDbtNodeAuthoringMetadata,
  reconcileDbtModelConnectedOrigin,
  resolveDbtSourceRelationshipSelection,
} from './canvasDbtAuthoringModel';

function buildDbtSourceNode(): CanonicalNode {
  return {
    id: 'source-orders',
    name: 'Raw Orders',
    pluginId: 'dvt',
    kind: 'dvt:source',
    role: 'input',
    status: 'idle',
    tags: ['authoring'],
    metadata: {
      dbt: {
        packageName: 'analytics',
        sourceName: 'raw',
        schemaName: 'raw',
        tableName: 'orders',
      },
    },
  };
}

function buildDbtModelNode(): CanonicalNode {
  return {
    id: 'model-orders',
    name: 'Orders Model',
    pluginId: 'dvt',
    kind: 'dvt:transform',
    role: 'transform',
    status: 'idle',
    tags: [],
    metadata: {
      config: {
        alias: 'orders_current',
      },
      dbt: {
        packageName: 'analytics',
        materialized: 'view',
        selectedSourceId: 'source-orders',
      },
    },
  };
}

function buildSourceEdge(): CanonicalEdge {
  return {
    id: 'edge-source-model',
    sourceId: 'source-orders',
    targetId: 'model-orders',
    relation: 'lineage',
  };
}

describe('canvas dbt authoring model', () => {
  it.each([
    {
      value: ' OrderItems / v2 ',
      sourceName: 'order_items_v2',
      tableName: 'order_items_v2',
      materialized: 'TABLE',
      expectedMaterialized: 'table',
    },
    {
      value: 'Métric 名',
      sourceName: 'm_tric',
      tableName: 'm_tric',
      materialized: 'ephemeral',
      expectedMaterialized: 'ephemeral',
    },
    {
      value: '!!!',
      sourceName: 'source',
      tableName: 'table',
      materialized: 'unknown',
      expectedMaterialized: 'view',
    },
    {
      value: undefined,
      sourceName: 'raw_orders',
      tableName: 'raw_orders',
      materialized: undefined,
      expectedMaterialized: 'view',
    },
  ])(
    'reads dbt identifier spelling and defaults for $value',
    ({ value, sourceName, tableName, materialized, expectedMaterialized }) => {
      const node = {
        ...buildDbtSourceNode(),
        metadata: { dbt: { sourceName: value, tableName: value, materialized } },
      };
      expect(createDbtNodeAuthoringMetadata(node)).toMatchObject({
        sourceName,
        tableName,
        materialized: expectedMaterialized,
      });
    }
  );

  it('applies the same spelling to dbt source and table metadata while preserving schema case', () => {
    const node = buildDbtSourceNode();
    const updated = applyDbtNodeAuthoringMetadata(node, {
      ...createDbtNodeAuthoringMetadata(node),
      sourceName: ' OrderItems / v2 ',
      tableName: 'Métric 名',
      schemaName: 'PhysicalSchema',
      materialized: 'TABLE',
    });
    expect(updated.metadata).toMatchObject({
      dbt: {
        sourceName: 'order_items_v2',
        tableName: 'm_tric',
        schemaName: 'PhysicalSchema',
        materialized: 'table',
      },
      config: { table: 'm_tric', schema: 'PhysicalSchema', materialized: 'table' },
    });
  });

  it('resolves the sole connected origin when duplicated selection metadata is stale', () => {
    const source = buildDbtSourceNode();

    expect(resolveDbtModelConnectedOrigin([source], 'detached-source')).toBe(source);
  });

  it('preserves an explicitly selected connected origin', () => {
    const firstSource = buildDbtSourceNode();
    const selectedSource = { ...firstSource, id: 'source-customers', name: 'Raw Customers' };

    expect(resolveDbtModelConnectedOrigin([firstSource, selectedSource], selectedSource.id)).toBe(
      selectedSource
    );
  });

  it('projects dbt source metadata into a route-owned authoring value object', () => {
    expect(createDbtNodeAuthoringMetadata(buildDbtSourceNode())).toEqual({
      packageName: 'analytics',
      sourceName: 'raw',
      schemaName: 'raw',
      tableName: 'orders',
      materialized: 'view',
      selectedSourceId: '',
      projectionColumns: null,
    });
  });

  it('uses canonical config relation fields when duplicated dbt metadata is stale', () => {
    const model = buildDbtModelNode();

    expect(
      createDbtNodeAuthoringMetadata({
        ...model,
        metadata: {
          ...model.metadata,
          config: {
            schema: 'mart',
            table: 'orders_current',
          },
          dbt: {
            packageName: 'analytics',
            schemaName: 'raw',
            tableName: 'stale_orders',
            materialized: 'view',
          },
        },
      })
    ).toMatchObject({
      schemaName: 'mart',
      tableName: 'orders_current',
    });
  });

  it('inherits the real connected origin schema while the model still has the default schema', () => {
    const model = applyDbtNodeAuthoringMetadata(buildDbtModelNode(), {
      ...createDbtNodeAuthoringMetadata(buildDbtModelNode()),
      schemaName: 'raw',
      selectedSourceId: '',
    });
    const source: CanonicalNode = {
      id: 'warehouse-orders',
      name: 'Warehouse Orders',
      pluginId: 'dvt.warehouse-source',
      kind: 'dvt:source',
      role: 'input',
      status: 'idle',
      tags: [],
      metadata: { schema: 'dvt', tableName: 'orders' },
    };

    const reconciled = reconcileDbtModelConnectedOrigin({
      node: model,
      nodes: [source, model],
      edges: [{ sourceId: source.id, targetId: model.id }],
    });

    expect(reconciled.metadata).toMatchObject({
      config: { schema: 'dvt', table: 'orders_current' },
      dbt: { schemaName: 'dvt', selectedSourceId: source.id },
    });
  });

  it('preserves an explicit model schema instead of replacing it with the origin schema', () => {
    const model = applyDbtNodeAuthoringMetadata(buildDbtModelNode(), {
      ...createDbtNodeAuthoringMetadata(buildDbtModelNode()),
      schemaName: 'mart',
      selectedSourceId: '',
    });
    const source: CanonicalNode = {
      ...buildDbtSourceNode(),
      metadata: {
        dbt: {
          packageName: 'analytics',
          sourceName: 'raw',
          schemaName: 'dvt',
          tableName: 'orders',
        },
      },
    };

    const reconciled = reconcileDbtModelConnectedOrigin({
      node: model,
      nodes: [source, model],
      edges: [buildSourceEdge()],
    });

    expect(createDbtNodeAuthoringMetadata(reconciled)).toMatchObject({
      schemaName: 'mart',
      selectedSourceId: source.id,
    });
  });

  it('applies dbt model config without losing existing canonical node metadata', () => {
    const model = buildDbtModelNode();

    expect(
      applyDbtNodeAuthoringMetadata(model, {
        packageName: 'analytics',
        sourceName: 'raw',
        schemaName: 'raw',
        tableName: 'orders',
        materialized: 'table',
        selectedSourceId: 'source-orders',
        projectionColumns: null,
      })
    ).toEqual({
      ...model,
      metadata: {
        ...model.metadata,
        config: {
          alias: 'orders_current',
          schema: 'raw',
          table: 'orders',
          materialized: 'table',
        },
        dbt: {
          packageName: 'analytics',
          sourceName: 'raw',
          schemaName: 'raw',
          tableName: 'orders',
          materialized: 'table',
          selectedSourceId: 'source-orders',
        },
      },
    });
  });

  it('strips legacy SQL instead of adopting it as graph-draft model authority', () => {
    const baseModel = buildDbtModelNode();
    const model = {
      ...baseModel,
      metadata: {
        ...baseModel.metadata,
        config: {
          ...(baseModel.metadata?.config as Record<string, unknown>),
          sql: 'select order_id, amount from raw.orders',
        },
        sql: 'select stale_order_id from legacy.orders',
      },
    };
    const updated = applyDbtNodeAuthoringMetadata(model, createDbtNodeAuthoringMetadata(model));

    expect(updated.metadata).not.toHaveProperty('sql');
    expect(updated.metadata?.config).not.toHaveProperty('sql');
    expect(createDbtNodeAuthoringMetadata(updated)).not.toHaveProperty('modelSql');
  });

  it('resolves the selected model origin from the visible dbt graph relation', () => {
    expect(
      resolveDbtSourceRelationshipSelection({
        node: buildDbtModelNode(),
        nodes: [buildDbtSourceNode(), buildDbtModelNode()],
        edges: [buildSourceEdge()],
      })
    ).toEqual({
      status: 'selected',
      sourceNodeId: 'source-orders',
      sourceName: 'raw',
      tableName: 'orders',
    });
  });

  it('never promotes the first connected source when the choice is ambiguous', () => {
    const model = buildDbtModelNode();
    const node = applyDbtNodeAuthoringMetadata(model, {
      ...createDbtNodeAuthoringMetadata(model),
      selectedSourceId: '',
    });
    const first = buildDbtSourceNode();
    const next = { ...first, id: 'next' };
    const edges = [buildSourceEdge(), { ...buildSourceEdge(), id: 'two', sourceId: next.id }];
    const args = { node, nodes: [first, next, node], edges };
    expect(resolveDbtSourceRelationshipSelection(args)).toEqual({
      status: 'blocked',
      reason: 'source_required',
    });
    expect(resolveDbtSourceRelationshipSelection({ ...args, edges: [...edges].reverse() })).toEqual(
      { status: 'blocked', reason: 'source_required' }
    );
  });

  it('fails closed when a dbt model selects a source that is not connected in the graph', () => {
    expect(
      resolveDbtSourceRelationshipSelection({
        node: buildDbtModelNode(),
        nodes: [buildDbtSourceNode(), buildDbtModelNode()],
        edges: [],
      })
    ).toEqual({
      status: 'blocked',
      reason: 'selected_source_not_connected',
    });
  });
});

it.each([
  {
    base: buildDbtModelNode(),
    physical: { modelAlias: 'orders_current' },
    field: 'alias',
    value: 'orders_current',
  },
  {
    base: buildDbtSourceNode(),
    physical: { database: 'landing' },
    field: 'database',
    value: 'landing',
  },
  {
    base: buildDbtSourceNode(),
    physical: { tableIdentifier: 'orders_v2' },
    field: 'identifier',
    value: 'orders_v2',
  },
])(
  'remembers a cleared $field after applying and reopening an imported node',
  ({ base, physical, field, value }) => {
    const node = { ...base, metadata: { ...base.metadata, ...physical } };
    const draft = createDbtNodeAuthoringMetadata(node);
    expect(draft).toHaveProperty(field, value);
    const updated = applyDbtNodeAuthoringMetadata(node, { ...draft, [field]: '' });
    const reopened = createDbtNodeAuthoringMetadata(updated);
    expect(reopened).toHaveProperty(field, '');
    expect(updated.metadata).toMatchObject(physical);
    expect(reopened.tableName).toBe(draft.tableName);
  }
);
