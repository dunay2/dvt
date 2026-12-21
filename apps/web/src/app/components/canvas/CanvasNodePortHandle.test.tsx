// @vitest-environment jsdom

import { ReactFlowProvider } from '@xyflow/react';
import { fireEvent } from '@testing-library/dom';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CanvasNodePortHandle } from './CanvasNodePortHandle';

describe('CanvasNodePortHandle', () => {
  let container: HTMLDivElement;
  let root: Root;
  let previousActEnvironment: boolean | undefined;

  beforeEach(() => {
    const globalObject = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    previousActEnvironment = globalObject.IS_REACT_ACT_ENVIRONMENT;
    globalObject.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    const globalObject = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
    if (previousActEnvironment === undefined) {
      Reflect.deleteProperty(globalObject, 'IS_REACT_ACT_ENVIRONMENT');
    } else {
      globalObject.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
    }
  });

  it('renders a stable source port handle with caller-owned accessible copy', () => {
    act(() => {
      root.render(
        <ReactFlowProvider>
          <CanvasNodePortHandle
            nodeId="orders"
            kind="source"
            id="orders-output"
            tone="source"
            label="Connect orders output"
          />
        </ReactFlowProvider>
      );
    });

    const handle = container.querySelector('[data-slot="canvas-node-port-handle"]');
    expect(handle).not.toBeNull();
    expect(handle?.getAttribute('data-port')).toBe('source');
    expect(handle?.getAttribute('data-tone')).toBe('source');
    expect(handle?.getAttribute('data-handleid')).toBe('orders-output');
    expect(handle?.getAttribute('aria-label')).toBe('Connect orders output');
  });

  it('renders passive compatibility hints without deciding edge admission', () => {
    act(() => {
      root.render(
        <ReactFlowProvider>
          <CanvasNodePortHandle
            nodeId="model"
            kind="target"
            id="model-input"
            tone="model"
            label="Connect model input"
            compatibility={{
              state: 'blocked',
              compatibleNodeNames: ['Source 1'],
              description: 'Connect a source or model before this transform.',
            }}
          />
        </ReactFlowProvider>
      );
    });

    const handle = container.querySelector('[data-slot="canvas-node-port-handle"]');
    expect(handle).not.toBeNull();
    expect(handle?.getAttribute('data-port')).toBe('target');
    expect(handle?.getAttribute('data-tone')).toBe('model');
    expect(handle?.getAttribute('data-port-compatibility')).toBe('blocked');
    expect(handle?.getAttribute('title')).toBe('Connect a source or model before this transform.');
  });

  it('renders human compatible node labels as an accessible visual hint', () => {
    act(() => {
      root.render(
        <ReactFlowProvider>
          <CanvasNodePortHandle
            nodeId="orders"
            kind="source"
            id="source-output"
            tone="source"
            label="Connect source output"
            compatibility={{
              state: 'available',
              compatibleNodeNames: ['Orders Model', 'Snapshot 1'],
              description: 'Compatible with Orders Model, Snapshot 1.',
            }}
          />
        </ReactFlowProvider>
      );
    });

    const handle = container.querySelector('[data-slot="canvas-node-port-handle"]');
    const hint = container.querySelector('[data-slot="canvas-node-port-compatibility-hint"]');

    expect(handle).not.toBeNull();
    expect(hint).not.toBeNull();
    expect(handle?.getAttribute('tabindex')).toBe('0');
    expect(hint?.textContent).toBe('Orders Model, Snapshot 1');
    expect(handle?.getAttribute('aria-describedby')).toBe(hint?.getAttribute('id'));
    expect(hint?.getAttribute('data-port')).toBe('source');
    expect(hint?.getAttribute('data-port-compatibility')).toBe('available');
  });

  it('limits idle port text and keeps every candidate available through focus and hover', () => {
    const names = Array.from({ length: 1_000 }, (_, i) => 'Orders ' + (i + 1));
    const full = names.join(', ');
    const description = 'Compatible with ' + full;
    act(() => {
      root.render(
        <ReactFlowProvider>
          <CanvasNodePortHandle
            nodeId="orders"
            kind="source"
            id="orders-output"
            compatibility={{ state: 'available', compatibleNodeNames: names, description }}
          />
        </ReactFlowProvider>
      );
    });

    const handle = container.querySelector<HTMLElement>('[data-slot="canvas-node-port-handle"]')!;
    const hint = document.getElementById(handle.getAttribute('aria-describedby')!)!;
    const summary = 'Orders 1, Orders 2, Orders 3 (+997)';
    expect(hint.textContent).toBe(summary);
    expect(handle.title).toBe(summary);
    act(() => handle.focus());
    expect(hint.textContent).toBe(full);
    expect(handle.title).toBe(description);
    act(() => {
      fireEvent.pointerOver(handle);
    });
    act(() => handle.blur());
    expect(hint.textContent).toBe(full);
    act(() => {
      fireEvent.pointerOut(handle);
    });
    expect(hint.textContent).toBe(summary);
    act(() => {
      fireEvent.pointerOver(handle);
    });
    expect(hint.textContent).toBe(full);
    expect(handle.getAttribute('aria-describedby')).toBe(hint.id);
  });

  it('activates a compact column port from Enter or Space without simulating drag', () => {
    const onActivate = vi.fn();
    act(() => {
      root.render(
        <ReactFlowProvider>
          <CanvasNodePortHandle
            nodeId="orders"
            kind="source"
            id="column:source:orders:order_id"
            tone="source"
            label="Connect order_id output"
            variant="column"
            active
            onActivate={onActivate}
          />
        </ReactFlowProvider>
      );
    });

    const handle = container.querySelector<HTMLElement>('[data-slot="canvas-node-port-handle"]');
    expect(handle?.getAttribute('data-port-variant')).toBe('column');
    expect(handle?.getAttribute('aria-pressed')).toBe('true');

    act(() => {
      fireEvent.keyDown(handle!, { key: 'Enter' });
      fireEvent.keyDown(handle!, { key: ' ' });
      fireEvent.keyDown(handle!, { key: 'Escape' });
    });

    expect(onActivate).toHaveBeenCalledTimes(2);
  });

  it('reveals only the endpoint used by a projected edge', () => {
    act(() => {
      root.render(
        <ReactFlowProvider
          initialEdges={[
            {
              id: 'orders-model',
              source: 'orders',
              sourceHandle: 'source',
              target: 'model',
              targetHandle: 'target',
            },
          ]}
        >
          <CanvasNodePortHandle nodeId="orders" kind="source" id="source" />
          <CanvasNodePortHandle nodeId="model" kind="target" id="target" />
          <CanvasNodePortHandle nodeId="model" kind="source" id="source" />
        </ReactFlowProvider>
      );
    });
    const ports = Array.from(
      container.querySelectorAll<HTMLElement>('[data-slot="canvas-node-port-handle"]')
    );
    expect(ports.map((port) => port.dataset.connected)).toEqual(['true', 'true', 'false']);
  });
});
