// @vitest-environment jsdom
import { act, useContext, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { Edge } from '@xyflow/react';
import { expect, it, vi } from 'vitest';

import { CanvasMeasuredColumnPorts, useMeasuredColumnEdges } from './canvasMeasuredColumnPorts';

const native = vi.hoisted(() => ({ getInternalNode: vi.fn() }));
vi.mock('@xyflow/react', () => ({
  useReactFlow: () => native,
}));

function MountedRow({ id }: Readonly<{ id: string }>): null {
  const notify = useContext(CanvasMeasuredColumnPorts);
  useLayoutEffect(() => notify?.(id, [id + '-field']), [id, notify]);
  return null;
}

function Canvas({
  edges,
  showTarget,
  compact,
}: Readonly<{ edges: Edge[]; showTarget: boolean; compact: boolean }>): JSX.Element {
  const ports = useMeasuredColumnEdges(edges, compact);
  return (
    <CanvasMeasuredColumnPorts.Provider value={ports.onColumnLayout}>
      <output>{ports.edges.map((edge) => edge.id).join(',')}</output>
      <MountedRow id="A" />
      {showTarget && <MountedRow id="B" />}
    </CanvasMeasuredColumnPorts.Provider>
  );
}

it('admits both newly measured handles in one frame, removes the hidden row and retains node dependencies', () => {
  const container = document.createElement('div');
  const root = createRoot(container);
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  const edges: Edge[] = [
    { id: 'dependency', source: 'A', target: 'B' },
    {
      id: 'field',
      type: 'columnLineage',
      source: 'A',
      sourceHandle: 'A-field',
      target: 'B',
      targetHandle: 'B-field',
    },
  ];
  function render(showTarget: boolean, compact = false): void {
    act(() => root.render(<Canvas edges={edges} showTarget={showTarget} compact={compact} />));
  }
  function measure(): void {
    native.getInternalNode.mockImplementation((id: string) => ({
      internals: { handleBounds: { [id === 'A' ? 'source' : 'target']: [{ id: id + '-field' }] } },
    }));
    act(() => {
      for (const callback of frames.values()) callback(0);
    });
  }
  try {
    native.getInternalNode.mockReturnValue(undefined);
    render(true);
    expect(container.textContent).toBe('dependency');
    measure();
    expect(container.textContent).toBe('dependency,field');
    render(true, true);
    expect(container.textContent).toBe('dependency');
    native.getInternalNode.mockReturnValue(undefined);
    render(true);
    expect(container.textContent).toBe('dependency');
    measure();
    expect(container.textContent).toBe('dependency,field');
    render(false);
    expect(container.textContent).toBe('dependency');
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
