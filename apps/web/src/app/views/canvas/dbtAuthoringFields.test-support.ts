import type { CanonicalNode } from '../../types/canonical';

export function buildDbtSourceNode(id: string, name: string, sourceName: string): CanonicalNode {
  return {
    id,
    name,
    pluginId: 'dvt',
    kind: 'dvt:source',
    role: 'input',
    status: 'idle',
    tags: [],
    metadata: {
      dbt: {
        packageName: 'analytics',
        sourceName,
        schemaName: 'raw',
        tableName: 'orders',
      },
      columns: [
        { name: 'order_id', type: 'bigint' },
        { name: 'customer', type: 'text' },
      ],
    },
  };
}

export function buildDbtModelNode(id = 'model-orders', name = 'Orders Model'): CanonicalNode {
  return {
    id,
    name,
    pluginId: 'dvt',
    kind: 'dvt:transform',
    role: 'transform',
    status: 'idle',
    tags: [],
    metadata: {
      dbt: {
        packageName: 'analytics',
        materialized: 'view',
      },
      columns: [
        { name: 'order_id', type: 'bigint' },
        { name: 'customer', type: 'text' },
      ],
    },
  };
}
