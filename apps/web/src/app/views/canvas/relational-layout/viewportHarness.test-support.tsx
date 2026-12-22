/** Mount the same relational layout session and viewport for camera, wheel and keyboard tests. */
import { act } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';
import { focusRelationalBoundary } from './relationalBoundaryFocus';
import { useCanvasRelationalTreeViewport } from '../useCanvasRelationalTreeViewport';
import { RelationalLayoutSession, useRelationalLayout } from './RelationalLayoutSession';
import type { CanvasRelationalTreeLayout } from '../canvasRelationalTreeGeometry';
import { canvasViewportScopeProps } from '../canvasViewportInteraction';

export function ViewportHarness({
  semanticRevision = 'initial',
  bounds,
}: Readonly<{
  semanticRevision?: string;
  bounds?: Pick<CanvasRelationalTreeLayout, 'origin' | 'width' | 'height'>;
}>): JSX.Element {
  const layout = useRelationalLayout();
  if (bounds != null) layout.contentSize.current = bounds;
  const viewport = useCanvasRelationalTreeViewport();
  return (
    <>
      <output>{viewport.zoom}</output>
      <button data-testid="fit" type="button" onClick={viewport.fit}>
        Fit
      </button>
      <div
        {...canvasViewportScopeProps}
        data-testid="viewport"
        data-semantic-revision={semanticRevision}
        ref={viewport.viewportRef}
        onPointerDown={viewport.onPointerDown}
        onPointerMove={viewport.onPointerMove}
        onPointerUp={viewport.onPointerUp}
        onFocusCapture={viewport.onFocusCapture}
        onKeyDown={focusRelationalBoundary}
      >
        <div data-testid="content" ref={viewport.contentRef} style={{ zoom: viewport.zoom }}>
          <button type="button">JOIN</button>
          <input aria-label="Value" />
        </div>
        {createPortal(
          <div role="menuitem" tabIndex={0}>
            Open operation
          </div>,
          document.body
        )}
      </div>
    </>
  );
}

export function mountViewportTest() {
  let resize: () => void;
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);

  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    })
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        resize = () => callback([], this as unknown as ResizeObserver);
      }
      observe(): void {}
      disconnect(): void {}
    }
  );
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() =>
    root.render(
      <RelationalLayoutSession>
        <ViewportHarness />
      </RelationalLayoutSession>
    )
  );
  const viewport = container.querySelector<HTMLDivElement>('[data-testid="viewport"]')!;
  const content = container.querySelector<HTMLDivElement>('[data-testid="content"]')!;
  const zoom = (): number => Number(container.querySelector('output')!.textContent);
  vi.spyOn(content, 'getBoundingClientRect').mockImplementation(() => {
    const [x, y] = content.style.translate.split(' ').map(Number.parseFloat);
    return { left: 20 + (x || 0) * zoom(), top: 20 + (y || 0) * zoom() } as DOMRect;
  });
  const wheel = (
    deltaY: number,
    options: WheelEventInit = {},
    target: Element = viewport
  ): WheelEvent => {
    const event = new WheelEvent('wheel', {
      deltaY,
      clientX: 200,
      clientY: 120,
      bubbles: true,
      cancelable: true,
      ...options,
    });
    act(() => {
      target.dispatchEvent(event);
    });
    return event;
  };
  return { container, root, viewport, content, resize: () => resize(), frames, wheel };
}
