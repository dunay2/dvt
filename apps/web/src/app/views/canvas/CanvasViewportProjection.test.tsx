// @vitest-environment jsdom
import { ReactFlow, ReactFlowProvider, useStoreApi } from '@xyflow/react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import {
  CanvasViewportProjection,
  useCanvasDropPosition,
  useCanvasViewportProjection,
} from './CanvasViewportProjection';

afterEach(() => vi.unstubAllGlobals());

it('projects live gestures without republishing readiness, pan or ordinary zoom to the graph', () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  );
  const element = document.createElement('div');
  const root = createRoot(element);
  const frames: ReturnType<typeof useCanvasViewportProjection>[] = [];
  let viewport: ReturnType<typeof useStoreApi>;
  let drop: ReturnType<typeof useCanvasDropPosition>;
  function Graph(): JSX.Element {
    drop = useCanvasDropPosition();
    viewport = useStoreApi();
    frames.push(useCanvasViewportProjection());
    return <ReactFlow />;
  }
  try {
    act(() =>
      root.render(
        <ReactFlowProvider>
          <CanvasViewportProjection>
            <Graph />
          </CanvasViewportProjection>
        </ReactFlowProvider>
      )
    );
    expect(viewport!.getState().panZoom).toBeTruthy();
    expect(frames).toHaveLength(1);
    const project = frames[0]!.screenToFlowPosition;
    act(() => viewport.setState({ transform: [15, 30, 0.5] }));
    expect(drop!({ clientX: 115, clientY: 130 })).toEqual({ x: 100, y: 160 });
    expect(project({ x: 115, y: 130 }, { snapToGrid: false })).toEqual({ x: 200, y: 200 });
    expect(frames).toHaveLength(1);
    act(() => viewport.setState({ transform: [0, 0, 2] }));
    act(() => viewport.setState({ transform: [90, 62, 2] }));
    act(() => viewport.setState({ transform: [90, 62, 1] }));
    expect(frames.map((frame) => frame.atMaximumZoom)).toEqual([false, true, false]);
    expect(project({ x: 100, y: 100 })).toEqual({ x: 10, y: 38 });
  } finally {
    act(() => root.unmount());
  }
});
