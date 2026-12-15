import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildRemoteDraftRecord,
  createUnrenderedHarness,
  createHarnessWithDraft,
  setCanvasLayoutNodePositions,
  setHarnessRemoteDraftRecord,
} from './useCanvasController.draftLifecycle.test.support';
import { setupCanvasControllerHarness } from './useCanvasController.test.harness';
import { setCanvasHarnessGraphQueryPending } from './useCanvasController.test.graphQuery';
import { useCanvasLayoutPersistence } from './useCanvasLayoutPersistence';

type LayoutPersistenceArgs = Parameters<typeof useCanvasLayoutPersistence>[0];
function LayoutPersistenceProbe({ args }: Readonly<{ args: LayoutPersistenceArgs }>): null {
  useCanvasLayoutPersistence(args);
  return null;
}

async function renderLayoutPersistenceProbe(args: LayoutPersistenceArgs): Promise<{
  cleanup: () => void;
  rerender: (nextArgs: LayoutPersistenceArgs) => Promise<void>;
}> {
  const container = document.createElement('div');
  const root: Root = createRoot(container);
  document.body.appendChild(container);

  await act(async () => {
    root.render(<LayoutPersistenceProbe args={args} />);
  });

  return {
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
    rerender: async (nextArgs) => {
      await act(async () => {
        root.render(<LayoutPersistenceProbe args={nextArgs} />);
      });
    },
  };
}

describe('useCanvasController persistence guards', () => {
  let harness: ReturnType<typeof setupCanvasControllerHarness>;

  beforeEach(async () => {
    harness = setupCanvasControllerHarness();
    await harness.renderProbe();
  });

  afterEach(() => {
    harness.cleanup();
  });

  async function checkDragStop(
    dropped: { x: number; y: number },
    first: { x: number; y: number },
    second: { x: number; y: number }
  ): Promise<void> {
    await act(async () => {
      harness.getLatestResult()?.handleNodeDragStop?.(
        {} as never,
        { id: 'node_1', position: dropped } as never,
        [
          { id: 'node_1', position: first },
          { id: 'node_2', position: second },
        ] as never
      );
    });

    expect(harness.state.store.setCanvasNodePositions).toHaveBeenCalledWith(
      'tenant-a::project-a::dev',
      {
        node_1: dropped,
        node_2: second,
      }
    );
  }

  it('persists node positions while graph query is pending after layout hydration', async () => {
    setCanvasHarnessGraphQueryPending(harness.state, harness.mocks, true);
    await harness.renderProbe();
    await checkDragStop({ x: 10, y: 20 }, { x: 10, y: 20 }, { x: 40, y: 80 });
  });

  it('queues a drag-stop payload until layout hydration settles', async () => {
    harness.state.store._hasHydrated = false;
    setCanvasHarnessGraphQueryPending(harness.state, harness.mocks, false);
    await harness.renderProbe();

    await act(async () => {
      harness.getLatestResult()?.handleNodeDragStop?.(
        {} as never,
        { id: 'node_1', position: { x: 225, y: 210 } } as never,
        [
          { id: 'node_1', position: { x: 0, y: 0 } },
          { id: 'node_2', position: { x: 100, y: 0 } },
        ] as never
      );
    });

    expect(harness.state.store.setCanvasNodePositions).not.toHaveBeenCalled();

    harness.state.store._hasHydrated = true;
    setCanvasHarnessGraphQueryPending(harness.state, harness.mocks, false);
    await harness.renderProbe();

    expect(harness.state.store.setCanvasNodePositions).toHaveBeenCalledWith(
      'tenant-a::project-a::dev',
      {
        node_1: { x: 225, y: 210 },
        node_2: { x: 100, y: 0 },
      }
    );
  });

  it('keeps cameras separate from project coordinates and rejects an invalid saved scale', async () => {
    harness.cleanup();
    const record = buildRemoteDraftRecord({
      nodeIds: ['node_1'],
      nodePositions: { node_1: { x: 0, y: 0 } },
      edges: [],
    });
    harness = await createHarnessWithDraft(record);
    vi.mocked(harness.state.store.setCanvasNodePositions).mockClear();
    const viewport = { x: -240, y: 72, zoom: 1.26 };
    const documentId = harness.getLatestResult()?.activeCanvasId;
    expect(documentId).toBeTruthy();
    await act(async () => {
      harness.getLatestResult()?.handleViewportChange(viewport);
    });
    await act(async () => {
      harness.getLatestResult()?.handleViewportChange({ ...viewport, zoom: Number.NaN });
    });
    expect(harness.state.store.setCanvasViewport).toHaveBeenCalledTimes(1);
    const key = JSON.stringify(['tenant-a::project-a::dev', documentId]);
    expect(harness.state.store.setCanvasViewport).toHaveBeenCalledWith(key, viewport);
    harness.state.store.canvasLayouts = {
      'tenant-a::project-a::dev': { nodePositions: {}, viewport: { x: 0, y: 0, zoom: 1 } },
      [key]: { nodePositions: {}, viewport },
    };
    await harness.renderProbe();
    expect(harness.getLatestResult()?.viewport).toEqual(viewport);
    harness.state.store.canvasLayouts = {
      [key]: { nodePositions: {}, viewport: { ...viewport, zoom: 0 } },
    };
    await harness.renderProbe();
    expect(harness.getLatestResult()?.viewport).toBeNull();
    expect(harness.state.store.setCanvasNodePositions).not.toHaveBeenCalled();
  });

  it('does not persist viewport while graph query is pending', async () => {
    setCanvasHarnessGraphQueryPending(harness.state, harness.mocks, true);
    await harness.renderProbe();

    await act(async () => {
      harness.getLatestResult()?.handleViewportChange({ x: 1, y: 2, zoom: 1.2 });
    });

    expect(harness.state.store.setCanvasViewport).not.toHaveBeenCalled();
  });

  it('persists the dragged node position from the drag-stop event payload', async () => {
    await checkDragStop({ x: 225, y: 210 }, { x: 0, y: 0 }, { x: 100, y: 0 });
  });

  it('preserves unselected positions when drag-stop reports only the dragged selection', async () => {
    harness.cleanup();
    harness = await createHarnessWithDraft(
      buildRemoteDraftRecord({
        nodeIds: ['node_1', 'node_2', 'node_3'],
        nodePositions: {
          node_1: { x: 0, y: 0 },
          node_2: { x: 250, y: 0 },
          node_3: { x: 640, y: 80 },
        },
        edges: [],
      })
    );
    harness.state.store.setCanvasNodePositions.mockClear();

    await act(async () => {
      harness.getLatestResult()?.handleNodeDragStop?.(
        {} as never,
        { id: 'node_1', position: { x: 225, y: 210 } } as never,
        [
          { id: 'node_1', position: { x: 225, y: 210 } },
          { id: 'node_2', position: { x: 475, y: 210 } },
        ] as never
      );
    });

    expect(harness.state.store.setCanvasNodePositions).toHaveBeenCalledTimes(1);
    expect(harness.state.store.setCanvasNodePositions).toHaveBeenLastCalledWith(
      'tenant-a::project-a::dev',
      {
        node_1: { x: 225, y: 210 },
        node_2: { x: 475, y: 210 },
        node_3: { x: 640, y: 80 },
      }
    );
  });

  it('does not persist an in-flight drag frame and persists the final drag-stop payload', async () => {
    harness.cleanup();
    harness = await createHarnessWithDraft(
      buildRemoteDraftRecord({
        nodeIds: ['node_1', 'node_2'],
        nodePositions: {
          node_1: { x: 0, y: 0 },
          node_2: { x: 100, y: 0 },
        },
        edges: [],
      })
    );
    harness.state.store.setCanvasNodePositions.mockClear();
    const draggedNode = { id: 'node_1', position: { x: 225, y: 210 } } as never;
    const allNodes = [
      { id: 'node_1', position: { x: 0, y: 0 } },
      { id: 'node_2', position: { x: 100, y: 0 } },
    ] as never;

    await act(async () => {
      harness
        .getLatestResult()
        ?.onNodesChange?.([
          { id: 'node_1', type: 'position', dragging: true, position: { x: 225, y: 210 } },
        ]);
    });

    expect(
      harness.getLatestResult()?.nodesWithImpact.find((node) => node.id === 'node_1')
    ).toMatchObject({ dragging: true, position: { x: 225, y: 210 } });
    expect(harness.state.store.setCanvasNodePositions).not.toHaveBeenCalled();

    await act(async () => {
      harness.getLatestResult()?.handleNodeDragStop?.({} as never, draggedNode, allNodes);
    });

    expect(harness.state.store.setCanvasNodePositions).toHaveBeenCalledTimes(1);
    expect(harness.state.store.setCanvasNodePositions).toHaveBeenCalledWith(
      'tenant-a::project-a::dev',
      {
        node_1: { x: 225, y: 210 },
        node_2: { x: 100, y: 0 },
      }
    );
  });

  it.each([
    { saved: 250, displayed: 448 },
    { saved: 510, displayed: 510 },
  ])(
    'persists the settled drag and keeps the neighbouring card at $displayed',
    async ({ saved, displayed }) => {
      harness.cleanup();
      harness = await createHarnessWithDraft(
        buildRemoteDraftRecord({
          nodeIds: ['node_1', 'node_2'],
          nodePositions: {
            node_1: { x: 0, y: 0 },
            node_2: { x: saved, y: 0 },
          },
          edges: [{ sourceId: 'node_1', targetId: 'node_2' }],
        })
      );

      await act(async () => {
        harness.getLatestResult()?.onNodesChange?.([
          {
            id: 'node_1',
            type: 'position',
            dragging: false,
            position: { x: 225, y: 210 },
          },
        ]);
      });

      expect(harness.state.store.setCanvasNodePositions).toHaveBeenCalledWith(
        'tenant-a::project-a::dev',
        {
          node_1: { x: 225, y: 210 },
          node_2: { x: displayed, y: 0 },
        }
      );
    }
  );

  it('leaves an observed drag completion to the drag-stop persistence boundary', async () => {
    const setCanvasNodePositions = vi.fn();
    const args: LayoutPersistenceArgs = {
      hasHydrated: true,
      isGraphQueryPending: false,
      workspaceLayoutKey: 'tenant-a::project-a::dev',
      nodes: [
        { id: 'node_1', position: { x: 225, y: 210 }, dragging: true, data: {} },
        { id: 'node_2', position: { x: 100, y: 0 }, data: {} },
      ],
      persistedViewport: null,
      persistedNodePositions: {},
      setCanvasViewport: vi.fn(),
      setCanvasNodePositions,
    };
    const mounted = await renderLayoutPersistenceProbe(args);

    await mounted.rerender({
      ...args,
      nodes: [
        { id: 'node_1', position: { x: 225, y: 210 }, data: {} },
        { id: 'node_2', position: { x: 100, y: 0 }, data: {} },
      ],
    });

    expect(setCanvasNodePositions).not.toHaveBeenCalled();
    mounted.cleanup();
  });

  it('does not rewrite persisted node positions for an unsettled live drag frame', async () => {
    const setCanvasNodePositions = vi.fn();
    const mounted = await renderLayoutPersistenceProbe({
      hasHydrated: true,
      isGraphQueryPending: false,
      workspaceLayoutKey: 'tenant-a::project-a::dev',
      nodes: [
        { id: 'node_1', position: { x: 225, y: 210 }, dragging: true, data: {} },
        { id: 'node_2', position: { x: 100, y: 0 }, data: {} },
      ],
      persistedViewport: null,
      persistedNodePositions: {},
      setCanvasViewport: vi.fn(),
      setCanvasNodePositions,
    });

    expect(setCanvasNodePositions).not.toHaveBeenCalled();
    mounted.cleanup();
  });

  it('prefers persisted node positions deterministically when syncing protected draft nodes', async () => {
    harness.cleanup();
    harness = await createHarnessWithDraft(
      buildRemoteDraftRecord({
        nodeIds: ['node_1'],
        nodePositions: {
          node_1: { x: 0, y: 0 },
        },
        edges: [],
      })
    );
    harness.state.store.canvasLayouts = {
      'tenant-a::project-a::dev': {
        viewport: { x: 0, y: 0, zoom: 1 },
        nodePositions: {
          node_1: { x: 320, y: 240 },
        },
      },
    };
    await harness.renderProbe();

    const node = harness
      .getLatestResult()
      ?.nodesWithImpact.find((candidate) => candidate.id === 'node_1');
    expect(node?.position).toEqual({ x: 320, y: 240 });
  });

  it('keeps locally persisted node positions when first bootstrap reads a remote draft', async () => {
    harness.cleanup();
    harness = createUnrenderedHarness();
    setHarnessRemoteDraftRecord(
      harness,
      buildRemoteDraftRecord({
        nodeIds: ['node_1'],
        nodePositions: {
          node_1: { x: 0, y: 0 },
        },
        edges: [],
      })
    );
    setCanvasLayoutNodePositions(harness, {
      node_1: { x: 320, y: 240 },
    });
    harness.state.store.setCanvasNodePositions.mockClear();

    await harness.renderProbe();
    await harness.renderProbe();

    const node = harness
      .getLatestResult()
      ?.nodesWithImpact.find((candidate) => candidate.id === 'node_1');

    expect(harness.state.store.setCanvasNodePositions).not.toHaveBeenCalledWith(
      'tenant-a::project-a::dev',
      {
        node_1: { x: 0, y: 0 },
      }
    );
    expect(node?.position).toEqual({ x: 320, y: 240 });
  });
});
