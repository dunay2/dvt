// @vitest-environment jsdom

import { act } from 'react';
import { describe, expect, it } from 'vitest';

import {
  buildCanonicalNode,
  buildViewportGraphModelArgs,
  renderViewportGraphModel,
} from './useCanvasViewportGraphModel.test.support';

describe('useCanvasViewportGraphModel layout', () => {
  it('spaces the original automatic grid without moving a manually arranged graph', async () => {
    const ids = ['one', 'two', 'three', 'four'];
    const graph = buildViewportGraphModelArgs({
      visibleNodeIds: ids,
      visibleEdges: [],
      draftSemanticGraph: {
        canonicalNodes: ids.map((id) => buildCanonicalNode(id, 'dvt:source', 'input')),
        canonicalEdges: [],
      },
      persistedNodePositions: {
        one: { x: 0, y: 0 },
        two: { x: 250, y: 0 },
        three: { x: 500, y: 0 },
        four: { x: 0, y: 150 },
      },
    });
    const mounted = await renderViewportGraphModel(graph);
    try {
      const positions = (): { x: number; y: number }[] =>
        mounted.readState()!.nodes.map((node) => node.position);
      expect(positions()[1]!.x).toBeGreaterThan(384);
      expect(positions()[3]!.y).toBeGreaterThan(180);
      const manual = { ...graph.persistedNodePositions, one: { x: -180, y: 220 } };
      await mounted.rerender({ ...graph, canvasId: 'manual', persistedNodePositions: manual });
      expect(positions()).toEqual(Object.values(manual));
    } finally {
      await mounted.cleanup();
    }
  });

  it('resets local card state when two Canvas documents use the same node id', async () => {
    const graph = buildViewportGraphModelArgs({
      visibleNodeIds: ['shared'],
      visibleEdges: [],
      draftSemanticGraph: {
        canonicalNodes: [buildCanonicalNode('shared', 'dvt:source', 'input')],
        canonicalEdges: [],
      },
    });
    const mounted = await renderViewportGraphModel({ ...graph, canvasId: 'orders' });
    try {
      await act(async () => {
        mounted
          .readState()!
          .setNodes((nodes) =>
            nodes.map((node) => ({ ...node, selected: true, position: { x: 700, y: 500 } }))
          );
      });
      await mounted.rerender({ ...graph, canvasId: 'orders' });
      expect(mounted.readState()!.nodes[0]?.selected).toBe(true);
      await mounted.rerender({ ...graph, canvasId: 'sales' });
      expect(mounted.readState()!.nodes[0]?.selected).not.toBe(true);
      expect(mounted.readState()!.nodes[0]?.position).not.toEqual({ x: 700, y: 500 });
    } finally {
      await mounted.cleanup();
    }
  });

  it('keeps live node positions ahead of persisted layout during viewport rerenders', async () => {
    const persistedNodePositions = {
      'source-node': { x: 40, y: 140 },
    };
    const args = buildViewportGraphModelArgs({
      visibleNodeIds: ['source-node'],
      visibleEdges: [],
      draftSemanticGraph: {
        canonicalNodes: [buildCanonicalNode('source-node', 'dvt:source', 'input')],
        canonicalEdges: [],
      },
      persistedNodePositions,
    });
    const mounted = await renderViewportGraphModel(args);

    try {
      expect(mounted.readState()?.nodes[0]?.position).toEqual({ x: 40, y: 140 });

      await act(async () => {
        mounted
          .readState()
          ?.setNodes((nodes) =>
            nodes.map((node) =>
              node.id === 'source-node'
                ? { ...node, position: { x: 225, y: 210 }, dragging: false }
                : node
            )
          );
        await Promise.resolve();
      });
      await mounted.rerender({
        ...args,
        persistedNodePositions: { ...persistedNodePositions },
      });

      expect(mounted.readState()?.nodes[0]?.position).toEqual({ x: 225, y: 210 });
    } finally {
      await mounted.cleanup();
    }
  });

  it('marks frozen viewport nodes as non-draggable without changing their position', async () => {
    const args = {
      ...buildViewportGraphModelArgs({
        visibleNodeIds: ['source-node'],
        visibleEdges: [],
        draftSemanticGraph: {
          canonicalNodes: [buildCanonicalNode('source-node', 'dvt:source', 'input')],
          canonicalEdges: [],
        },
        persistedNodePositions: {
          'source-node': { x: 40, y: 140 },
        },
      }),
      frozenNodeIds: new Set(['source-node']),
    } satisfies Parameters<typeof renderViewportGraphModel>[0] & {
      frozenNodeIds: ReadonlySet<string>;
    };
    const mounted = await renderViewportGraphModel(args);

    try {
      expect(mounted.readState()?.nodes[0]).toMatchObject({
        id: 'source-node',
        position: { x: 40, y: 140 },
        draggable: false,
      });
    } finally {
      await mounted.cleanup();
    }
  });

  it('reconciles draggable state when a mounted node is frozen or unfrozen', async () => {
    const baseArgs = buildViewportGraphModelArgs({
      visibleNodeIds: ['source-node'],
      visibleEdges: [],
      draftSemanticGraph: {
        canonicalNodes: [buildCanonicalNode('source-node', 'dvt:source', 'input')],
        canonicalEdges: [],
      },
      persistedNodePositions: {
        'source-node': { x: 40, y: 140 },
      },
    });
    const mounted = await renderViewportGraphModel(baseArgs);

    try {
      expect(mounted.readState()?.nodes[0]).toMatchObject({
        id: 'source-node',
        draggable: true,
      });

      await mounted.rerender({
        ...baseArgs,
        frozenNodeIds: new Set(['source-node']),
      });

      expect(mounted.readState()?.nodes[0]).toMatchObject({
        id: 'source-node',
        draggable: false,
      });

      await mounted.rerender({
        ...baseArgs,
        frozenNodeIds: new Set(),
      });

      expect(mounted.readState()?.nodes[0]).toMatchObject({
        id: 'source-node',
        draggable: true,
      });
    } finally {
      await mounted.cleanup();
    }
  });
});
