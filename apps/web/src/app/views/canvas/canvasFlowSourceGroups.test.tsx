// @vitest-environment jsdom
import { act } from 'react';
import { screen, fireEvent } from '@testing-library/dom';
import { GraphNodeGroupedSources } from '../../plugins/graph/GraphNodeInputResources';
import type { GroupedSource } from '../../plugins/graph/graphNodeColumnContracts';
import { setupGraphCard } from '../../plugins/graph/graphNodeCard.test-support';
import { spaceFlowInputCards, projectCanvasCompactedSources } from './canvasFlowSourceGroups';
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
  protectedSources = new Set<string>(),
  showLineage = false,
  inspectedId?: string
): { nodes: Node[]; edges: Edge[] } {
  const placements: Node[] = nodes.map(({ id, name }, x) => ({
    id,
    data: { name, columns: [{ name: 'item_id', type: 'integer' }] },
    position: { x, y: 0 },
  }));
  const inputs = indexCanvasModelInputCards(nodes, edges);
  const presented = projectCanvasModelInputNodes(placements, {
    ...inputs,
    protectedSources,
    showLineage,
    inspectedId,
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
    const shared = { sourceId: 'lines', label: 'lines', consumers: 2 };
    expect(compact.nodes[3]?.data.groupedSources).toMatchObject([
      { ...shared, modelId: 'sales' },
      { sourceId: 'products', modelId: 'sales', label: 'products', consumers: 1 },
    ]);
    expect(compact.nodes[4]?.data.groupedSources).toMatchObject([{ ...shared, modelId: 'report' }]);
    expect(compact.nodes.map((n) => n.position)).toEqual(graph.nodes.map((n) => n.position));
    expect(projectCanvasCompactedSources(graph, 'expanded')).toBe(graph);
    expect(graph.nodes.some((n) => n.hidden)).toBe(false);
    expect(graph.edges.some((e) => e.hidden)).toBe(false);
  });
  it('reserves space below expanded inputs without committing a new position', () => {
    const model = (y: number, height: number): Node => ({
      position: { x: 50, y },
      measured: { width: 320, height },
      data: { groupedSources: [] },
      id: String(y),
    });
    const first = model(0, 248);
    const second = model(140, 72);
    const hidden = { ...model(200, 340), hidden: true };
    const cards = [second, hidden, first];
    const spaced = spaceFlowInputCards(cards);
    expect(spaced[0]?.position.y).toBe(272);
    expect(spaced[2]).toBe(first);
    expect(spaced[1]).toBe(hidden);
    expect(second.position.y).toBe(140);
    expect(spaceFlowInputCards([second, model(0, 72)])[0]).toBe(second);
  });
  it('keeps one input instance per model with column or impact layers enabled', () => {
    const graph = project(links, new Set(), true);
    const compact = projectCanvasCompactedSources(graph, 'group');
    const inputs = compact.nodes.flatMap(
      (n) => (n.data.groupedSources as GroupedSource[] | undefined) ?? []
    );
    expect(inputs.map((row) => [row.modelId, row.sourceId])).toEqual([
      ['sales', 'lines'],
      ['sales', 'products'],
      ['report', 'lines'],
    ]);
    expect(new Set(inputs.map((row) => row.id)).size).toBe(3);
    expect(compact.edges.filter((e) => !e.hidden).map((e) => e.id)).toEqual(['sales-report']);
    expect(projectCanvasCompactedSources(graph, 'expanded')).toBe(graph);
  });
  it('preserves both input rows when inspecting a shared source', () => {
    const graph = project(links, new Set(), false, 'lines');
    const compact = projectCanvasCompactedSources(graph, 'group');
    expect(compact.nodes[0]?.hidden).toBe(true);
    for (const card of compact.nodes.slice(3)) {
      expect(card.data.groupedSources).toContainEqual(
        expect.objectContaining({ sourceId: 'lines', modelId: card.id })
      );
    }
  });
  it('resolves inherited and rebound inputs without drawing inherited wires', () => {
    const repeated = { ...entry('repeat'), definitionId: 'sales' };
    const rebound = {
      ...entry('rebound'),
      definitionId: 'sales',
      instanceSource: { nodeId: 'products' },
    };
    const edges = [link('lines', 'sales')];
    const index = indexCanvasModelInputCards(
      [...nodes, repeated, rebound, { ...entry('loading'), definitionId: 'absent' }],
      edges
    );
    expect([...index.flowSourceConsumers.get('lines')!]).toEqual(['sales', 'repeat']);
    expect([...index.flowSourceConsumers.get('products')!]).toEqual(['rebound']);
    expect(edges).toHaveLength(1);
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
  it('shows fields independently and inspects the actual source from either group', async () => {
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
    const selectParent = vi.fn();
    document.addEventListener('click', selectParent, { once: true });
    const rows = screen.getAllByRole('button', { name: /lines.*\(1\)/i });
    expect(rows).toHaveLength(2);
    await act(async () => {
      fireEvent.click(rows[0]!);
    });
    document.removeEventListener('click', selectParent);
    expect(selectParent).not.toHaveBeenCalled();
    expect(rows.map((row) => row.getAttribute('aria-expanded'))).toEqual(['true', 'false']);
    expect(screen.getAllByText('item_id')).toHaveLength(1);
    expect(inspect).not.toHaveBeenCalled();
    const sources = screen.getAllByRole('button', { name: /lines .*2/ });
    expect(sources).toHaveLength(2);
    for (const source of sources) fireEvent.click(source);
    expect(inspect.mock.calls).toEqual([['lines'], ['lines']]);
  });
});
