import { describe, expect, it } from 'vitest';
import type { Edge, Node } from '@xyflow/react';

import { getLayoutedElements } from './canvasGraphUtils';

function graph(): { nodes: Node[]; edges: Edge[] } {
  return {
    nodes: [
      { id: 'source', position: { x: 0, y: 0 }, data: {} },
      { id: 'target', position: { x: 0, y: 0 }, data: {} },
    ],
    edges: [{ id: 'source-target', source: 'source', target: 'target' }],
  };
}

type MeasuredCard = Node & { measured: { width: number; height: number } };

function measuredCards(): { nodes: MeasuredCard[]; edges: Edge[] } {
  const links = [
    ['source-a', 'model-a'],
    ['source-b', 'model-a'],
    ['source-c', 'model-b'],
    ['model-a', 'model-c'],
    ['model-b', 'model-c'],
    ['model-c', 'model-d'],
  ] as const;
  const ids = new Set(links.flat());
  const nodes = [...ids].map((id, index) => ({
    id,
    position: { x: 0, y: 0 },
    data: {},
    measured: { width: 360 + index * 7, height: 255 + index * 14 },
  }));
  const edges = links.map(([source, target]) => ({ id: `${source}-${target}`, source, target }));
  return { nodes, edges };
}

function intersects(a: MeasuredCard, b: MeasuredCard): boolean {
  return (
    a.position.x < b.position.x + b.measured.width &&
    a.position.x + a.measured.width > b.position.x &&
    a.position.y < b.position.y + b.measured.height &&
    a.position.y + a.measured.height > b.position.y
  );
}

describe('getLayoutedElements', () => {
  it('separates three expanded sources and four models using their measured card bounds', () => {
    const { nodes, edges } = measuredCards();
    const layout = getLayoutedElements(nodes, edges, { gridSize: 20, snapToGrid: true });
    const byId = new Map(layout.nodes.map((node) => [node.id, node]));

    layout.nodes.forEach((card, index) => {
      for (const neighbor of layout.nodes.slice(index + 1)) {
        expect(intersects(card, neighbor), `${card.id} / ${neighbor.id}`).toBe(false);
      }
    });
    for (const edge of layout.edges) {
      const source = byId.get(edge.source)!;
      expect(source.position.x + source.measured.width).toBeLessThan(
        byId.get(edge.target)!.position.x
      );
    }
  });

  it('preserves the existing Canvas defaults', () => {
    const { nodes, edges } = graph();
    const layout = getLayoutedElements(nodes, edges);

    expect(layout.nodes[0]?.position).toEqual({ x: 0, y: 0 });
    expect(layout.nodes[1]?.position).toEqual({ x: 350, y: 0 });
    expect(layout.edges).toBe(edges);
  });

  it('accepts bounded semantic-workbench Dagre options without another layout helper', () => {
    const first = graph();
    const second = graph();
    const options = {
      nodeSize: { width: 184, height: 58 },
      ranker: 'network-simplex' as const,
      ranksep: 92,
      nodesep: 34,
      marginx: 24,
      marginy: 24,
    };

    const layout = getLayoutedElements(first.nodes, first.edges, options);
    const repeated = getLayoutedElements(second.nodes, second.edges, options);

    expect(layout.nodes.map((node) => node.position)).toEqual([
      { x: 24, y: 24 },
      { x: 300, y: 24 },
    ]);
    expect(repeated.nodes.map((node) => node.position)).toEqual(
      layout.nodes.map((node) => node.position)
    );
  });
});
