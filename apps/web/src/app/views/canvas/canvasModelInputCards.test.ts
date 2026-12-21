import { projectCanvasCompactedSources } from './canvasFlowSourceGroups';
import type { Edge, Node } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import { indexCanvasModelInputCards, projectCanvasModelInputNodes } from './canvasModelInputCards';

const node = (id: string, role: 'input' | 'transform'): CanonicalNode => ({
  id,
  name: id,
  pluginId: 'dvt',
  kind: role === 'input' ? 'dvt:source' : 'dvt:transform',
  role,
  status: 'idle',
  tags: [],
  metadata: {
    authority: 'dbt-project-files',
    columns: [{ name: 'customer_id', type: 'integer' }],
  },
});

const edge = (
  sourceId: string,
  targetId: string,
  relation: CanonicalEdge['relation'] = 'lineage'
): CanonicalEdge => ({ id: `${sourceId}-${targetId}`, sourceId, targetId, relation });

describe('dbt Model input cards', () => {
  const nodes = [
    node('customer', 'input'),
    node('orders', 'transform'),
    node('sales', 'transform'),
  ];

  it('distinguishes similar resources even when their short IDs collide', () => {
    const upstream = ['west-173a', 'east-173a', 'north-726b'].map((id) => ({
      ...node(id, 'input'),
      name: 'Sales',
    }));
    const { inputsByModelId } = indexCanvasModelInputCards(
      [...upstream, node('total', 'transform')],
      upstream.map((item) => edge(item.id, 'total'))
    );
    expect(inputsByModelId.get('total')?.map(({ label }) => label)).toEqual([
      'Sales · #west-173a',
      'Sales · #east-173a',
      'Sales · #726b',
    ]);
    expect(upstream.map((item) => item.name)).toEqual(['Sales', 'Sales', 'Sales']);
  });

  it('keeps homonymous sources independently inspectable in a compact model', () => {
    const inputs = ['west-173a', 'north-726b'].map((id) => ({
      id,
      position: { x: 0, y: 0 },
      data: { name: 'Orders', flowConsumers: new Set(['model']) },
    }));
    const target = { id: 'model', position: { x: 10, y: 0 }, data: {} };
    const result = projectCanvasCompactedSources(
      { nodes: [...inputs, target], edges: [] },
      'group'
    );
    expect(result.nodes.find((item) => item.id === 'model')?.data.groupedSources).toMatchObject([
      { sourceId: 'west-173a', label: 'Orders · #173a' },
      { sourceId: 'north-726b', label: 'Orders · #726b' },
    ]);
  });

  it('groups resolved resources by stable identity and retains their fields', () => {
    const projection = indexCanvasModelInputCards(nodes, [
      edge('customer', 'sales'),
      edge('orders', 'sales'),
      edge('customer', 'sales'),
      edge('missing', 'sales'),
      edge('customer', 'sales', 'validation'),
    ]);
    expect(projection.inputsByModelId.get('sales')).toEqual([
      {
        id: 'customer',
        label: 'customer',
        kind: 'dvt:source',
        columns: [{ name: 'customer_id', type: 'integer' }],
      },
      {
        id: 'orders',
        label: 'orders',
        kind: 'dvt:transform',
        columns: [{ name: 'customer_id', type: 'integer' }],
      },
    ]);
  });

  it('compacts only a source with one outgoing dependency and no other relationship', () => {
    const exclusive = indexCanvasModelInputCards(nodes, [
      edge('customer', 'sales'),
      edge('orders', 'sales'),
    ]);
    expect(exclusive.compactSourceOwner.get('customer')).toBe('sales');
    expect(exclusive.compactSourceOwner.has('orders')).toBe(false);

    const shared = indexCanvasModelInputCards(nodes, [
      edge('customer', 'sales'),
      edge('customer', 'orders'),
    ]);
    expect(shared.compactSourceOwner.has('customer')).toBe(false);
    expect(shared.inputsByModelId.get('orders')?.[0]?.id).toBe('customer');

    const validated = indexCanvasModelInputCards(nodes, [
      edge('customer', 'sales'),
      edge('customer', 'orders', 'validation'),
    ]);
    expect(validated.compactSourceOwner.has('customer')).toBe(false);
  });

  it('changes only the rendered visibility and keeps the selected source available', () => {
    const placements: Node[] = nodes.map(({ id }) => ({ id, data: {}, position: { x: 0, y: 0 } }));
    const edges: Edge[] = [{ id: 'line', source: 'customer', target: 'sales' }];
    const inputs = indexCanvasModelInputCards(nodes, [edge('customer', 'sales')]);
    const projection = {
      ...inputs,
      protectedSources: new Set<string>(),
      showLineage: false,
    };
    const compacted = projectCanvasCompactedSources({
      nodes: projectCanvasModelInputNodes(placements, projection),
      edges,
    });
    expect(compacted.nodes[0]?.hidden).toBe(true);
    expect(compacted.edges[0]?.hidden).toBe(true);
    expect(placements[0]?.hidden).toBeUndefined();
    expect(edges[0]?.hidden).toBeUndefined();

    const inspected = projectCanvasModelInputNodes(placements, {
      ...projection,
      inspectedId: 'customer',
    });
    expect(
      projectCanvasCompactedSources({ nodes: inspected, edges }).nodes[0]?.hidden
    ).toBeUndefined();
    expect(
      projectCanvasCompactedSources({ nodes: inspected, edges }, 'group').nodes[0]?.hidden
    ).toBe(true);
    const protectedNodes = projectCanvasModelInputNodes(placements, {
      ...projection,
      protectedSources: new Set(['customer']),
    });
    expect(projectCanvasCompactedSources({ nodes: protectedNodes, edges }).nodes[0]).toBe(
      placements[0]
    );
  });
});
