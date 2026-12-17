import {
  projectAuthoredCardPositions,
  projectCanvasRelationalMovableCards,
} from './projectCanvasRelationalMovableCards';
import { describe, expect, it } from 'vitest';
import { projectCanvasCompactJoinLayout } from './canvasCompactJoinGroups';
import { layoutCanvasRelationalTree } from './canvasRelationalTreeGeometry';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import type { CanvasStagedOperation } from './canvasStagedOperation';

function node(
  id: string,
  operator: CanvasRelationalTreeNode['operator']
): CanvasRelationalTreeNode {
  return {
    relationId: id,
    locator: id,
    operator,
    substraitKind: 'pending',
    displayName: operator === 'read' ? 'customers' : null,
    sourceRef: null,
    output: { fields: [] },
    expressionRefs: [],
    decorations: [],
    children: [],
  };
}

const placed = [
  node('a', 'read'),
  node('b', 'read'),
  node('c', 'read'),
  node('left', 'join'),
  node('tail', 'join'),
];
const stages: readonly CanvasStagedOperation[] = [
  { id: 'left', operation: 'left_join', inputs: ['a', 'b'] },
  { id: 'tail', operation: 'inner_join', inputs: ['left', 'c'] },
];

describe('compact JOIN geometry', () => {
  it('folds onto the new terminal and preserves repeated source names as distinct occurrences', () => {
    const graph = layoutCanvasRelationalTree(null, new Map(), new Map(), placed);
    const compact = projectCanvasCompactJoinLayout(graph, stages, new Set(['left']));
    expect(compact.layout.nodes.map(({ node }) => node.relationId)).toEqual(['tail']);
    expect(compact.groups.get('tail')?.inputs.map((input) => input.relationId)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(compact.groups.get('tail')?.stages.map((stage) => stage.relationId)).toEqual([
      'left',
      'tail',
    ]);
    expect(projectCanvasCompactJoinLayout(graph, stages, new Set()).layout).toBe(graph);
  });

  it('retains the boundary to a source shared with a different operation', () => {
    const graph = layoutCanvasRelationalTree(null, new Map(), new Map(), [
      ...placed,
      node('outside', 'filter'),
    ]);
    const operations: readonly CanvasStagedOperation[] = [
      ...stages,
      { id: 'outside', operation: 'filter', inputs: ['a'] },
    ];
    const compact = projectCanvasCompactJoinLayout(graph, operations, new Set(['left']));
    expect(compact.layout.nodes.map(({ node }) => node.relationId)).toEqual([
      'a',
      'c',
      'left',
      'tail',
      'outside',
    ]);
    expect(compact.groups.get('left')?.inputs.map((input) => input.relationId)).toEqual(['a', 'b']);
  });
});

function sharedQueryJoin(locator: string): CanvasRelationalTreeNode {
  const producer = node('base', 'project');
  const first = {
    ...node('one', 'reference'),
    displayName: 'base',
    children: [{ role: 'input' as const, ordinal: 0, node: producer }],
  };
  const second = { ...node('two', 'reference'), displayName: 'base', sharedInputLocator: locator };
  return {
    ...node('pair', 'join'),
    children: [
      { role: 'left', ordinal: 0, node: first },
      { role: 'right', ordinal: 1, node: second },
    ],
  };
}

it('folds both uses of a shared query while retaining its single producer and two JOIN ports', () => {
  const graph = layoutCanvasRelationalTree(sharedQueryJoin('base'));
  const compact = projectCanvasCompactJoinLayout(graph, [], new Set(['pair']));
  expect(compact.layout.nodes.map(({ node }) => node.relationId).sort()).toEqual(['base', 'pair']);
  expect(compact.groups.get('pair')?.inputs.map((input) => input.relationId)).toEqual([
    'one',
    'two',
  ]);
  expect(compact.layout.edges.map((edge) => [edge.parentLocator, edge.role, edge.ordinal])).toEqual(
    [
      ['pair', 'left', 0],
      ['pair', 'right', 1],
    ]
  );
  expect(new Set(compact.layout.edges.map((edge) => edge.toY)).size).toBe(2);
  expect(compact.layout.width).toBeLessThan(graph.width);
  const positions = projectAuthoredCardPositions(
    projectCanvasRelationalMovableCards(compact.layout),
    'base',
    { x: 130, y: 60 }
  );
  expect(positions.get('pair')?.x).toBe(
    graph.nodes.find((entry) => entry.node.relationId === 'pair')!.x
  );
  const x = (id: string): number =>
    compact.layout.nodes.find((entry) => entry.node.relationId === id)!.x;
  expect(x('pair') - x('base')).toBe(296);
  expect(compact.layout.output!.x).toBeGreaterThan(x('pair') + 224);
  expect(graph.nodes).toHaveLength(4);
  expect(graph.edges).toHaveLength(4);
  expect(projectCanvasCompactJoinLayout(graph, [], new Set()).layout).toBe(graph);
});

it('keeps an unresolved reference visible instead of hiding the missing dependency', () => {
  const graph = layoutCanvasRelationalTree(sharedQueryJoin('absent'));
  const compact = projectCanvasCompactJoinLayout(graph, [], new Set(['pair']));
  expect(compact.layout.nodes.some(({ node }) => node.relationId === 'two')).toBe(true);
});
