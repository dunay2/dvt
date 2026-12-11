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
