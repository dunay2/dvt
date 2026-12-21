// @vitest-environment jsdom

import { act, useLayoutEffect } from 'react';
import { withTestQueryClient } from '../../../testing/reactQueryHarness';
import { useCanvasViewportGraphModel } from './useCanvasViewportGraphModel';
import { describe, expect, it, vi } from 'vitest';
import { useCanvasLayoutPersistence } from './useCanvasLayoutPersistence';

import {
  buildCanonicalNode,
  buildViewportGraphModelArgs,
  renderViewportGraphModel,
} from './useCanvasViewportGraphModel.test.support';

describe('useCanvasViewportGraphModel layout', () => {
  it('reuses the semantic edge projection across geometry updates only', async () => {
    const graph = buildViewportGraphModelArgs({
      visibleNodeIds: ['orders'],
      visibleEdges: [],
      draftSemanticGraph: {
        canonicalNodes: [buildCanonicalNode('orders', 'dvt:source', 'input')],
        canonicalEdges: [],
      },
    });
    const canonicalEdgeBySignature = new Map(graph.canonicalEdgeBySignature);
    const reads = vi.spyOn(canonicalEdgeBySignature, 'values');
    const args = { ...graph, canonicalEdgeBySignature };
    const mounted = await renderViewportGraphModel(args);
    try {
      reads.mockClear();
      await mounted.rerender({ ...args, persistedNodePositions: { orders: { x: 510, y: 120 } } });
      expect(reads).not.toHaveBeenCalled();
      await mounted.rerender({ ...args, visibleNodeIds: [] });
      expect(reads).toHaveBeenCalled();
      expect(mounted.readState()!.nodes).toHaveLength(0);
    } finally {
      await mounted.cleanup();
    }
  });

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
      await mounted.rerender({
        ...args,
        persistedNodePositions: { 'source-node': { x: 225, y: 210 } },
      });
      // Once the drop is acknowledged, opening a saved layout must move that same card.
      await mounted.rerender(args);
      expect(mounted.readState()?.nodes[0]?.position).toEqual({ x: 40, y: 140 });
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

it('keeps a view restored during a Flow switch and still accepts later layout changes', async () => {
  const graph = buildViewportGraphModelArgs({
    visibleNodeIds: ['shared'],
    visibleEdges: [],
    draftSemanticGraph: {
      canonicalNodes: [buildCanonicalNode('shared', 'dvt:source', 'input')],
      canonicalEdges: [],
    },
  });
  const restored = { x: 810, y: 77 };
  let position: { x: number; y: number } | undefined;
  function Probe({ canvasId, x }: Readonly<{ canvasId: string; x: number }>): null {
    const { nodes, onNodesChange } = useCanvasViewportGraphModel({
      ...graph,
      canvasId,
      persistedNodePositions: { shared: { x, y: 10 } },
    });
    position = nodes[0]?.position;
    useLayoutEffect(() => {
      if (canvasId === 'target')
        onNodesChange([{ id: 'shared', type: 'position', position: restored }]);
    }, [canvasId, onNodesChange]);
    return null;
  }
  const mounted = await withTestQueryClient(<Probe canvasId="first" x={21} />);
  try {
    await mounted.render(<Probe canvasId="target" x={37} />);
    expect(position).toEqual(restored);
    await mounted.render(<Probe canvasId="target" x={520} />);
    expect(position).toEqual({ x: 520, y: 10 });
  } finally {
    await mounted.cleanup();
  }
});

it('retains the command position when a new card first joins the projection', async () => {
  const model = buildCanonicalNode('model', 'dvt:transform', 'transform');
  const graph = buildViewportGraphModelArgs({
    visibleNodeIds: [],
    visibleEdges: [],
    draftSemanticGraph: { canonicalNodes: [model], canonicalEdges: [] },
  });
  const mounted = await renderViewportGraphModel(graph);
  try {
    const position = { x: 1780, y: 430 };
    await act(async () => {
      mounted.readState()!.setNodes([{ id: model.id, position, data: {} }]);
    });
    const admitted = { ...graph, visibleNodeIds: [model.id] };
    await mounted.rerender(admitted);
    expect(mounted.readState()!.nodes[0]?.position).toEqual(position);
    const restored = { x: 391, y: 81 };
    await mounted.rerender({ ...admitted, persistedNodePositions: { model: restored } });
    expect(mounted.readState()!.nodes[0]?.position).toEqual(restored);
  } finally {
    await mounted.cleanup();
  }
});

it('does not publish the previous drag while adopting a saved layout', async () => {
  const graph = buildViewportGraphModelArgs({
    visibleNodeIds: ['model'],
    visibleEdges: [],
    draftSemanticGraph: {
      canonicalNodes: [buildCanonicalNode('model', 'dvt:transform', 'transform')],
      canonicalEdges: [],
    },
  });
  const save = vi.fn();
  const drop = { x: 340, y: 180 };
  const restored = { x: 810, y: 77 };
  let move: ReturnType<typeof useCanvasViewportGraphModel>['onNodesChange'];
  let displayed: typeof drop | undefined;
  function Probe({ position }: Readonly<{ position: typeof drop }>): null {
    const persistedNodePositions = { model: position };
    const { nodes, onNodesChange } = useCanvasViewportGraphModel({
      ...graph,
      persistedNodePositions,
    });
    move = onNodesChange;
    displayed = nodes[0]?.position;
    useCanvasLayoutPersistence({
      nodes,
      persistedNodePositions,
      hasHydrated: true,
      isGraphQueryPending: false,
      workspaceLayoutKey: 'scope',
      persistedViewport: null,
      setCanvasViewport: vi.fn(),
      setCanvasNodePositions: save,
    });
    return null;
  }

  const mounted = await withTestQueryClient(<Probe position={{ x: 0, y: 0 }} />);
  try {
    await act(async () =>
      move([{ type: 'position', id: 'model', position: drop, dragging: false }])
    );
    expect(save).toHaveBeenCalledExactlyOnceWith('scope', { model: drop });
    await mounted.render(<Probe position={drop} />);
    await mounted.render(<Probe position={restored} />);
    expect(displayed).toEqual(restored);
    expect(save).toHaveBeenCalledTimes(1);
    const next = { x: 520, y: 120 };
    await act(async () =>
      move([{ type: 'position', id: 'model', position: next, dragging: false }])
    );
    expect(save).toHaveBeenLastCalledWith('scope', { model: next });
  } finally {
    await mounted.cleanup();
  }
});

it('accepts the first layout measurement when a delayed Flow opens or reopens', async () => {
  const source = buildCanonicalNode('source', 'dvt:source', 'input');
  const model = buildCanonicalNode('model', 'dvt:transform', 'transform');
  const draftSemanticGraph = { canonicalNodes: [source, model], canonicalEdges: [] };
  const full = buildViewportGraphModelArgs({
    draftSemanticGraph,
    visibleNodeIds: [source.id, model.id],
    visibleEdges: [{ sourceId: source.id, targetId: model.id }],
  });
  const empty = buildViewportGraphModelArgs({
    draftSemanticGraph,
    visibleNodeIds: [],
    visibleEdges: [],
  });
  const frames: number[][] = [];
  const dimensions = { width: 384, height: 179 };
  function Probe({ populated }: Readonly<{ populated: boolean }>): null {
    const { nodes, edges, onNodesChange } = useCanvasViewportGraphModel({
      ...(populated ? full : empty),
      canvasId: 'flow',
    });
    useLayoutEffect(() => {
      frames.push([nodes.length, edges.length, nodes[0]?.measured?.height ?? 0]);
    });
    // React Flow reports dimensions before passive effects reconcile the graph.
    useLayoutEffect(() => {
      if (populated) onNodesChange([{ id: source.id, type: 'dimensions', dimensions }]);
    }, [populated, onNodesChange]);
    return null;
  }

  const mounted = await withTestQueryClient(<Probe populated={false} />);
  try {
    expect(frames[0]).toEqual([0, 0, 0]);
    for (let opening = 0; opening < 2; opening++) {
      frames.length = 0;
      await mounted.render(<Probe populated />);
      expect(frames[0]).toEqual([2, 1, 0]);
      expect(frames.at(-1)).toEqual([2, 1, dimensions.height]);
      frames.length = 0;
      await mounted.render(<Probe populated={false} />);
      expect(frames[0]).toEqual([0, 0, 0]);
    }
  } finally {
    await mounted.cleanup();
  }
});
