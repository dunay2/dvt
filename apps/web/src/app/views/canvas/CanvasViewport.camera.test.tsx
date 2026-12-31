// @vitest-environment jsdom

import { act } from 'react';
import { screen } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@xyflow/react', () => import('./canvasViewportXyflowTestAdapter'));
vi.mock(
  '../../plugins/nodeTypeRegistry',
  () => import('./canvasViewportNodeTypeRegistryTestAdapter')
);

import {
  createCanvasViewportHarness,
  getCanvasViewportXyflowState,
  type CanvasViewportProps,
} from './CanvasViewport.testHarness';

const xyflowState = getCanvasViewportXyflowState();

describe('Canvas viewport camera', () => {
  let container: HTMLDivElement;
  let renderViewport: (props?: Partial<CanvasViewportProps>) => Promise<CanvasViewportProps>;
  let unmountViewport: () => void;
  let placed: (id: string) => void;

  beforeEach(() => {
    const harness = createCanvasViewportHarness();
    container = harness.container;
    renderViewport = harness.render;
    unmountViewport = harness.unmount;
    placed = harness.placed;
  });

  afterEach(() => {
    unmountViewport();
    vi.useRealTimers();
  });

  it('centers the requested Canvas node when its minimap node is activated', async () => {
    const onNodesChange = vi.fn();
    const nodesWithImpact = [
      { id: 'orders', position: { x: 0, y: 0 }, data: {}, selected: true },
      { id: 'customers', position: { x: 3600, y: 2200 }, data: {} },
    ];
    await renderViewport({ nodesWithImpact, onNodesChange });

    expect(xyflowState.miniMapOnNodeClick).toBeTypeOf('function');
    xyflowState.miniMapOnNodeClick?.(new MouseEvent('click'), nodesWithImpact[1]!);

    expect(onNodesChange).toHaveBeenCalledWith([
      { id: 'orders', type: 'select', selected: false },
      { id: 'customers', type: 'select', selected: true },
    ]);
    expect(xyflowState.fitView).toHaveBeenCalledWith({
      nodes: [expect.objectContaining({ id: 'customers' })],
      padding: 0.5,
      maxZoom: 0.9,
      duration: 180,
    });
  });

  it('uses current nodes and capabilities through the callback captured by an empty minimap', async () => {
    const initialChanges = vi.fn();
    await renderViewport({
      nodesWithImpact: [],
      canSelectNodes: false,
      onNodesChange: initialChanges,
    });
    const retainedClick = xyflowState.miniMapOnNodeClick!;
    const target = { id: 'later-node', position: { x: 2400, y: 1200 }, data: {} };
    const currentChanges = vi.fn();
    await renderViewport({
      nodesWithImpact: [target],
      canSelectNodes: true,
      onNodesChange: currentChanges,
    });

    retainedClick(new MouseEvent('click'), target);
    expect(currentChanges).toHaveBeenCalledWith([
      { id: target.id, type: 'select', selected: true },
    ]);
    expect(initialChanges).not.toHaveBeenCalled();
    expect(xyflowState.fitView).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nodes: [expect.objectContaining({ id: target.id, position: target.position })],
      })
    );

    currentChanges.mockClear();
    const movedTarget = { ...target, position: { x: 4800, y: 2400 } };
    await renderViewport({
      nodesWithImpact: [movedTarget],
      canSelectNodes: false,
      onNodesChange: currentChanges,
    });
    retainedClick(new MouseEvent('click'), target);
    expect(currentChanges).not.toHaveBeenCalled();
    expect(xyflowState.fitView).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nodes: [expect.objectContaining({ id: target.id, position: movedTarget.position })],
      })
    );
  });

  it('keeps drop coordinates in an empty Flow and reveals only a clipped new card once', async () => {
    const doc = { sourceCatalogueCanvasId: 'live-flow' };
    await renderViewport({ ...doc, nodesWithImpact: [] });
    const pane = container.querySelector('[data-slot="canvas-viewport-context-surface"]')!;
    Object.defineProperties(pane, { clientWidth: { value: 1081 }, clientHeight: { value: 800 } });
    const measured = { width: 384, height: 110 };
    const first = { id: 'customers', data: {}, position: { x: 120, y: 100 }, measured };
    const other = { ...first, id: 'orders', position: { x: 120, y: 340 } };
    const next = { ...first, id: 'sales', position: { x: 1030, y: 400 } };
    placed(first.id);
    await renderViewport({ ...doc, nodesWithImpact: [first] });
    expect(xyflowState.fitView).not.toHaveBeenCalled();
    placed(other.id);
    await renderViewport({ ...doc, nodesWithImpact: [first, other] });
    expect(xyflowState.setViewport).not.toHaveBeenCalled();
    const pan = xyflowState.lastReactFlowProps?.onMoveStart as (event: Event) => void;
    pan(new Event('pointerdown'));
    placed(next.id);
    await renderViewport({
      ...doc,
      nodesWithImpact: [first, other, { ...next, measured: undefined }],
    });
    expect(xyflowState.setViewport).not.toHaveBeenCalled();
    await renderViewport({ ...doc, nodesWithImpact: [first, other, next] });
    expect(xyflowState.setViewport).toHaveBeenCalledExactlyOnceWith(
      { x: 1081 - (1030 + 384 + 8), y: 0, zoom: 1 },
      { duration: 0 }
    );
    await renderViewport({
      ...doc,
      nodesWithImpact: [first, other, { ...next, data: { label: 'renamed' } }],
    });
    expect(xyflowState.setViewport).toHaveBeenCalledOnce();
  });

  it('keeps already visible inputs together with a model created at the far edge', async () => {
    const doc = { sourceCatalogueCanvasId: 'auto-flow' };
    await renderViewport({ ...doc, nodesWithImpact: [] });
    const pane = container.querySelector('[data-slot="canvas-viewport-context-surface"]')!;
    Object.defineProperties(pane, { clientWidth: { value: 1081 }, clientHeight: { value: 800 } });
    const measured = { width: 384, height: 110 };
    const input = { id: 'customers', data: {}, position: { x: 120, y: 100 }, measured };
    const model = { ...input, id: 'sales', position: { x: 1030, y: 400 } };
    placed(input.id);
    await renderViewport({ ...doc, nodesWithImpact: [input] });
    placed(model.id);
    await renderViewport({ ...doc, nodesWithImpact: [input, model] });
    expect(xyflowState.setViewport).toHaveBeenCalledOnce();
    const [camera] = xyflowState.setViewport.mock.calls[0]!;
    expect(camera.zoom).toBeGreaterThanOrEqual(0.7);
    expect(camera.x + (input.position.x - 8) * camera.zoom).toBeGreaterThanOrEqual(0);
    expect(camera.x + (model.position.x + measured.width + 8) * camera.zoom).toBeLessThanOrEqual(
      1081
    );
  });

  it('discards a delayed placement when switching to another Flow with the same id', async () => {
    await renderViewport({ sourceCatalogueCanvasId: 'a', nodesWithImpact: [] });
    placed('local');
    const card = {
      id: 'local',
      data: {},
      position: { x: 980, y: 100 },
      measured: { width: 384, height: 110 },
    };
    await renderViewport({ sourceCatalogueCanvasId: 'b', nodesWithImpact: [card] });
    expect(xyflowState.fitView).toHaveBeenCalledOnce();
    expect(xyflowState.setViewport).not.toHaveBeenCalled();
  });

  it('frames compact groups once, without waiting for hidden origins to be measured', async () => {
    const source = { id: 'origin', position: { x: 0, y: 0 }, data: {}, hidden: true };
    const model = {
      id: 'model',
      position: { x: 400, y: 0 },
      data: {},
      measured: { width: 320, height: 90 },
    };
    const props = { sourceCatalogueCanvasId: 'folded' };
    await renderViewport({ ...props, nodesWithImpact: [source] });
    expect(xyflowState.fitView).not.toHaveBeenCalled();
    await renderViewport({ ...props, nodesWithImpact: [source, model] });
    expect(xyflowState.fitView).toHaveBeenCalledExactlyOnceWith({ padding: 0.32, maxZoom: 0.82 });
    await renderViewport({
      ...props,
      nodesWithImpact: [{ ...source, hidden: false, measured: model.measured }, model],
    });
    expect(xyflowState.fitView).toHaveBeenCalledTimes(1);
  });

  it('keeps the current zoom when a control unfolds grouped sources before the move ends', async () => {
    const saved = { x: 100, y: 80, zoom: 0.595315 };
    const current = { ...saved, zoom: saved.zoom * 1.2 };
    const model = {
      id: 'model',
      position: { x: 400, y: 100 },
      data: {},
      measured: { width: 320, height: 90 },
    };
    const source = {
      ...model,
      id: 'source',
      position: { x: 0, y: 0 },
      data: { name: 'Orders', flowConsumers: new Set(['model']) },
    };
    const props = {
      sourceCatalogueCanvasId: 'folded',
      viewport: saved,
      nodesWithImpact: [source, model],
      edges: [{ id: 'dependency', source: 'source', target: 'model' }],
      onViewportChange: vi.fn(),
    };
    await renderViewport({ ...props, viewport: { ...saved, x: 99 } });
    const pane = container.querySelector('[data-slot="canvas-viewport-context-surface"]')!;
    Object.defineProperties(pane, { clientWidth: { value: 1081 }, clientHeight: { value: 800 } });
    await renderViewport(props);
    expect(screen.getByTestId('canvas-viewport').hasAttribute('data-overview')).toBe(true);
    xyflowState.setViewport.mockClear();
    const camera = vi.spyOn(xyflowState, 'getViewport').mockReturnValue(current);
    try {
      xyflowState.controls.onZoomIn?.();
      const { onMove, onMoveEnd } = xyflowState.lastReactFlowProps as {
        onMove: (event: null, value: typeof current) => void;
        onMoveEnd: (event: null, value: typeof current) => void;
      };
      act(() => onMove(null, current));
      expect(screen.getByTestId('canvas-viewport').hasAttribute('data-overview')).toBe(false);
      expect(xyflowState.setViewport).not.toHaveBeenCalled();
      onMoveEnd(null, current);
      expect(props.onViewportChange).toHaveBeenCalledExactlyOnceWith(current);
    } finally {
      camera.mockRestore();
    }
  });

  it('keeps the graph surface mounted and fits only the newly opened document', async () => {
    await renderViewport({ sourceCatalogueCanvasId: 'orders' });
    const surface = screen.getByTestId('canvas-viewport');
    const node = { id: 'item', position: { x: 120, y: 80 }, data: {} };
    const sales = {
      sourceCatalogueCanvasId: 'sales',
      nodesWithImpact: [{ ...node, measured: { width: 384, height: 170 } }],
    };
    await renderViewport({ sourceCatalogueCanvasId: 'sales', nodesWithImpact: [node] });
    expect(screen.getByTestId('canvas-viewport')).toBe(surface);
    expect(xyflowState.fitView).not.toHaveBeenCalled();
    await renderViewport(sales);
    expect(xyflowState.fitView).toHaveBeenCalledTimes(1);
    await renderViewport(sales);
    await renderViewport({
      ...sales,
      sourceCatalogueCanvasId: 'items',
      viewport: { x: 8, y: 9, zoom: 1 },
    });
    expect(xyflowState.fitView).toHaveBeenCalledTimes(1);
    expect(xyflowState.setViewport).toHaveBeenCalledWith({ x: 8, y: 9, zoom: 1 }, { duration: 0 });
  });

  it.each(['onZoomIn', 'onZoomOut', 'onFitView'] as const)(
    'remembers %s once and ignores later search moves',
    async (control) => {
      const viewport = { x: -240, y: 88, zoom: 1.28 };
      const onViewportChange = vi.fn();
      const props = { sourceCatalogueCanvasId: 'sales', onViewportChange };
      await renderViewport(props);
      const end = xyflowState.lastReactFlowProps?.onMoveEnd as (
        event: null,
        value: typeof viewport
      ) => void;
      xyflowState.controls[control]?.();
      end(null, viewport);
      end(null, { x: 10, y: 15, zoom: 1 });
      expect(onViewportChange).toHaveBeenCalledExactlyOnceWith(viewport);
      await renderViewport({ ...props, viewport });
      xyflowState.setViewport.mockClear();
      await renderViewport({ ...props, viewport });
      expect(xyflowState.setViewport).not.toHaveBeenCalled();
    }
  );

  it('observes the whole dock for automatic framing while Properties shares its width', async () => {
    const observe = watchResizeTargets();
    try {
      await renderViewport({
        sourceCatalogueCanvasId: 'orders',
        wrapInspector: (surface) => (
          <div data-testid="dock" data-canvas-inspector-dock="">
            {surface}
          </div>
        ),
        nodesWithImpact: [
          { id: 'a', position: { x: 10, y: 20 }, data: {}, measured: { width: 320, height: 140 } },
        ],
      });
      expect(observe).toHaveBeenCalledWith(screen.getByTestId('dock'));
      expect(observe).not.toHaveBeenCalledWith(screen.getByTestId('canvas-viewport'));
      expect(xyflowState.fitView).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  function watchResizeTargets(): ReturnType<typeof vi.fn> {
    const observe = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = observe;
        disconnect = vi.fn();
      }
    );
    return observe;
  }

  it('does not register resize auto-fit for a deliberately clipped document', async () => {
    const observe = watchResizeTargets();
    try {
      await renderViewport({
        sourceCatalogueCanvasId: 'orders',
        viewport: { x: -480, y: 0, zoom: 1.28 },
        nodesWithImpact: [
          {
            id: 'clipped',
            data: {},
            position: { x: 0, y: 0 },
            measured: { width: 320, height: 140 },
          },
        ],
      });
      expect(observe).not.toHaveBeenCalledWith(screen.getByTestId('canvas-viewport'));
      expect(xyflowState.fitView).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('restores a persisted viewport instead of forcing fitView', async () => {
    await renderViewport({
      viewport: { x: 120, y: 48, zoom: 0.68 },
    });

    expect(xyflowState.lastReactFlowProps).toMatchObject({
      fitView: false,
      defaultViewport: { x: 120, y: 48, zoom: 0.68 },
    });
    expect(xyflowState.setViewport).toHaveBeenCalledWith(
      { x: 120, y: 48, zoom: 0.68 },
      { duration: 0 }
    );
  });
});
