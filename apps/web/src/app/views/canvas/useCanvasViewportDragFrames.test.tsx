// @vitest-environment jsdom
import type { Node, NodeChange, ReactFlowProps } from '@xyflow/react';
import { act } from 'react';
import {
  ComparisonExplorer,
  DocumentForeground,
  DocumentVisible,
} from '../../components/shell/workbenchContext';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@xyflow/react', () => import('./canvasViewportXyflowTestAdapter'));
vi.mock(
  '../../plugins/nodeTypeRegistry',
  () => import('./canvasViewportNodeTypeRegistryTestAdapter')
);

import {
  createCanvasViewportHarness,
  getCanvasViewportXyflowState,
} from './CanvasViewport.testHarness';

const nodes: Node[] = ['left', 'right', 'still'].map((id, index) => ({
  id,
  position: { x: index * 350, y: 20 },
  data: {
    name: id,
    pluginKind: 'dvt:transform',
    pluginId: 'dvt',
    role: 'transform',
    status: 'idle',
    tags: [],
  },
}));
function flow(): ReactFlowProps {
  return getCanvasViewportXyflowState().lastReactFlowProps as ReactFlowProps;
}
function move(id: string, x: number, dragging: boolean): NodeChange {
  return { type: 'position', id, dragging, position: { x, y: 45 } };
}
function dispatch(changes: NodeChange[]): void {
  act(() => flow().onNodesChange!(changes));
}
function positions(): Node['position'][] | undefined {
  return flow().nodes?.map((node) => node.position);
}

function observeTestPane(container: HTMLElement) {
  const listeners = new Map<Element, () => void>();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly deliver: () => void) {}
      observe(target: Element): void {
        listeners.set(target, this.deliver);
      }
      disconnect(): void {
        for (const [target, deliver] of listeners) {
          if (deliver === this.deliver) listeners.delete(target);
        }
      }
    }
  );
  return (width: number) => {
    const pane = container.querySelector('[data-slot="canvas-viewport-context-surface"]')!;
    Object.defineProperties(pane, {
      clientWidth: { configurable: true, value: width },
      clientHeight: { configurable: true, value: 500 },
    });
    listeners.get(pane)!();
  };
}

describe('Canvas pointer movement', () => {
  let harness: ReturnType<typeof createCanvasViewportHarness>;
  beforeEach(() => {
    harness = createCanvasViewportHarness();
  });
  afterEach(() => harness.unmount());

  it('releases the resize observer while hidden and resumes in an unfocused split pane', async () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = observe;
        disconnect = disconnect;
      }
    );
    const show = (visible: boolean): ReturnType<typeof harness.render> =>
      harness.render({
        sourceCatalogueCanvasId: 'orders',
        nodesWithImpact: nodes.map((node) => ({ ...node, measured: { width: 310, height: 110 } })),
        wrapInspector: (surface) => (
          <DocumentVisible.Provider value={visible}>
            <DocumentForeground.Provider value={false}>
              <div data-canvas-inspector-dock="">{surface}</div>
            </DocumentForeground.Provider>
          </DocumentVisible.Provider>
        ),
      });
    try {
      await show(true);
      const dock = harness.container.querySelector('[data-canvas-inspector-dock]');
      expect(observe).toHaveBeenCalledWith(dock);
      disconnect.mockClear();
      observe.mockClear();
      await show(false);
      expect(disconnect).toHaveBeenCalled();
      expect(observe).not.toHaveBeenCalledWith(dock);
      await show(true);
      expect(observe).toHaveBeenCalledWith(dock);
      expect(getCanvasViewportXyflowState().fitView).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('coalesces resize deliveries outside measurement and drops work from inactive panes', async () => {
    const resize = observeTestPane(harness.container);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    try {
      const show = (
        visible: boolean,
        { canvasId = 'orders', split = false } = {}
      ): ReturnType<typeof harness.render> =>
        harness.render({
          sourceCatalogueCanvasId: canvasId,
          nodesWithImpact: nodes.map((node) => ({
            ...node,
            measured: { width: 310, height: 110 },
          })),
          wrapInspector: (surface) => (
            <DocumentVisible.Provider value={visible}>
              <ComparisonExplorer.Provider value={split ? harness.container : null}>
                {surface}
              </ComparisonExplorer.Provider>
            </DocumentVisible.Provider>
          ),
        });
      await show(true);
      const { fitView, setViewport } = getCanvasViewportXyflowState();
      resize(1200);
      vi.advanceTimersToNextFrame();
      expect(fitView).toHaveBeenCalledTimes(1);
      resize(620);
      await show(true, { split: true });
      expect(setViewport).toHaveBeenCalledTimes(1);
      expect(setViewport.mock.calls[0]?.[0].zoom).toBeLessThan(0.7);
      setViewport.mockClear();
      resize(570);
      resize(480);
      expect(setViewport).not.toHaveBeenCalled();
      vi.advanceTimersToNextFrame();
      expect(setViewport).toHaveBeenCalledTimes(1);
      resize(380);
      await show(false);
      vi.advanceTimersToNextFrame();
      expect(setViewport).toHaveBeenCalledTimes(1);
      await show(true);
      resize(370);
      await show(true, { canvasId: 'another' });
      setViewport.mockClear();
      vi.advanceTimersToNextFrame();
      expect(setViewport).not.toHaveBeenCalled();
      resize(1200);
      vi.advanceTimersToNextFrame();
      expect(setViewport).not.toHaveBeenCalled();
      resize(500);
      flow().onMoveStart?.(new MouseEvent('mousedown'), { x: 0, y: 0, zoom: 1 });
      vi.advanceTimersToNextFrame();
      expect(setViewport).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('keeps gestures and zoom events local to the document even with shared card ids', async () => {
    const initial = { nodesWithImpact: nodes, canMoveNodes: true, onNodesChange: vi.fn() };
    await harness.render({ ...initial, sourceCatalogueCanvasId: 'original' });
    const previous = flow();
    dispatch([move('left', 76, true)]);
    await harness.render({ ...initial, sourceCatalogueCanvasId: 'sibling' });
    expect(positions()?.[0]).toEqual(nodes[0]!.position);
    const sibling = flow();
    act(() => previous.onNodesChange?.([move('left', 76, false)]));
    act(() => previous.onMove?.(null, { x: 0, y: 0, zoom: 0.4 }));
    act(() => sibling.onMove?.(null, { x: 300, y: 45, zoom: 0.9 }));
    expect(flow()).toBe(sibling);
    expect(initial.onNodesChange).not.toHaveBeenCalled();
  });

  it('renders intermediate selection positions without routing each pointer update through the workspace', async () => {
    const onNodesChange = vi.fn();
    await harness.render({ nodesWithImpact: nodes, canMoveNodes: true, onNodesChange });
    const stationary = flow().nodes![2];
    dispatch([move('left', 9, true), move('right', 359, true)]);
    expect(positions()).toEqual([{ x: 9, y: 45 }, { x: 359, y: 45 }, nodes[2]!.position]);
    dispatch([move('left', 15, true), move('right', 365, true)]);
    expect(onNodesChange).not.toHaveBeenCalled();
    expect(flow().nodes![2]).toBe(stationary);
    const release = [move('left', 15, false), move('right', 365, false)];
    dispatch(release);
    expect(onNodesChange.mock.calls).toEqual([[release]]);
  });

  it('forgets a provisional position when the node disappears from the source graph', async () => {
    const initial = { nodesWithImpact: nodes, canMoveNodes: true, onNodesChange: vi.fn() };
    await harness.render(initial);
    dispatch([move('left', 80, true)]);
    await harness.render({ ...initial, nodesWithImpact: nodes.slice(1) });
    await harness.render(initial);
    expect(positions()?.[0]).toEqual(nodes[0]!.position);
    expect(initial.onNodesChange).not.toHaveBeenCalled();
  });

  it('forwards selection and keyboard updates and discards an unfinished gesture when the Canvas changes', async () => {
    const onNodesChange = vi.fn();
    const initial = { nodesWithImpact: nodes, canMoveNodes: true, onNodesChange };
    await harness.render({ ...initial, catalogueScopeKey: 'one' });
    const selection: NodeChange = { type: 'select', id: 'right', selected: true };
    dispatch([move('left', 44, true), selection]);
    expect(onNodesChange.mock.calls).toEqual([[[selection]]]);
    expect(positions()?.[0]).toEqual({ x: 44, y: 45 });
    await harness.render({ ...initial, catalogueScopeKey: 'two' });
    expect(positions()?.[0]).toEqual(nodes[0]!.position);
    const keyboard = { type: 'position' as const, id: 'left', position: { x: 8, y: 20 } };
    dispatch([keyboard]);
    expect(onNodesChange.mock.calls).toEqual([[[selection]], [[keyboard]]]);
  });
});
