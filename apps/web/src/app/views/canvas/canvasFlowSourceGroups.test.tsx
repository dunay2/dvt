// @vitest-environment jsdom
import { screen, fireEvent } from '@testing-library/dom';
import { GraphNodeGroupedSources } from '../../plugins/graph/GraphNodeInputResources';
import type { GroupedSource } from '../../plugins/graph/graphNodeColumnContracts';
import { setupGraphCard } from '../../plugins/graph/graphNodeCard.test-support';
import { projectCanvasCompactedSources } from './canvasFlowSourceGroups';
import { describe, expect, it, vi } from 'vitest';
import type { Node, Edge } from '@xyflow/react';
import type { CanonicalNode, CanonicalEdge } from '../../types/canonical';
import { indexCanvasModelInputCards, projectCanvasModelInputNodes } from './canvasModelInputCards';

function entry(id: string, input = false): CanonicalNode {
  return {
    id,
    name: id,
    role: input ? 'input' : 'transform',
    kind: input ? 'dvt:source' : 'dvt:transform',
    pluginId: 'dvt',
    status: 'idle',
    tags: [],
  };
}
function link(
  sourceId: string,
  targetId: string,
  relation: CanonicalEdge['relation'] = 'lineage'
): CanonicalEdge {
  return { id: sourceId + '-' + targetId, sourceId, targetId, relation };
}
const nodes = [
  entry('lines', true),
  entry('products', true),
  entry('unused', true),
  entry('sales'),
  entry('report'),
];
const links = [
  link('lines', 'sales'),
  link('products', 'sales'),
  link('lines', 'report'),
  link('sales', 'report'),
];

function project(
  edges = links,
  protectedSources = new Set<string>()
): { nodes: Node[]; edges: Edge[] } {
  const placements: Node[] = nodes.map(({ id, name }, x) => ({
    id,
    data: { name },
    position: { x, y: 0 },
  }));
  const inputs = indexCanvasModelInputCards(nodes, edges);
  const presented = projectCanvasModelInputNodes(placements, {
    ...inputs,
    protectedSources,
    compaction: { active: true, toggle: () => undefined },
  });
  return {
    nodes: presented,
    edges: edges.map(({ id, sourceId, targetId }) => ({ id, source: sourceId, target: targetId })),
  };
}

describe('Flow model groups', () => {
  it('folds shared and exclusive sources into their consumers without hiding the chain or duplicating references', () => {
    const graph = project([...links, { ...links[0]!, id: 'parallel' }]);
    const compact = projectCanvasCompactedSources(graph, 'group');
    expect(compact.nodes.filter((n) => !n.hidden).map((n) => n.id)).toEqual([
      'unused',
      'sales',
      'report',
    ]);
    expect(compact.edges.filter((e) => !e.hidden).map((e) => e.id)).toEqual(['sales-report']);
    const shared = { id: 'lines', label: 'lines', consumers: 2 };
    expect(compact.nodes[3]?.data.groupedSources).toEqual([
      shared,
      { id: 'products', label: 'products', consumers: 1 },
    ]);
    expect(compact.nodes[4]?.data.groupedSources).toEqual([shared]);
    expect(compact.nodes.map((n) => n.position)).toEqual(graph.nodes.map((n) => n.position));
    expect(projectCanvasCompactedSources(graph, 'expanded')).toBe(graph);
    expect(graph.nodes.some((n) => n.hidden)).toBe(false);
    expect(graph.edges.some((e) => e.hidden)).toBe(false);
  });
  it.each([
    link('lines', 'report', 'validation'),
    link('report', 'lines'),
    link('lines', 'missing'),
  ])('preserves mixed dependencies %o', (edge) => {
    const graph = project([...links, edge], new Set(['products']));
    expect(projectCanvasCompactedSources(graph, 'group')).toBe(graph);
  });
  it('leaves selected dependencies exposed for editing', () => {
    const graph = project(links, new Set(['products']));
    graph.edges[0]!.selected = true;
    expect(projectCanvasCompactedSources(graph, 'group')).toBe(graph);
  });
  it('keeps the original source when a consumer placement is absent', () => {
    const graph = project(links, new Set(['products']));
    graph.nodes.pop();
    expect(projectCanvasCompactedSources(graph, 'group')).toBe(graph);
  });
});

describe('Flow input rows', () => {
  const cardView = setupGraphCard();
  it('opens the actual source from either group', () => {
    const graph = project();
    const inspect = vi.fn();
    graph.nodes[0]!.data.onInspectNode = inspect;
    const { nodes: cards } = projectCanvasCompactedSources(graph, 'group');
    cardView.render(
      <>
        {cards
          .filter((n) => n.data.groupedSources)
          .map((card) => (
            <GraphNodeGroupedSources
              key={card.id}
              sources={card.data.groupedSources as GroupedSource[]}
            />
          ))}
      </>
    );
    const sources = screen.getAllByRole('button', { name: /lines .*2/ });
    expect(sources).toHaveLength(2);
    for (const source of sources) fireEvent.click(source);
    expect(inspect.mock.calls).toEqual([['lines'], ['lines']]);
  });
});
