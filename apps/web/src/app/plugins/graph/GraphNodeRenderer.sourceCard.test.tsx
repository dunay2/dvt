// @vitest-environment jsdom

import { fireEvent } from '@testing-library/dom';
import { ReactFlowProvider } from '@xyflow/react';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { CanonicalNode } from '../../types/canonical';
import { dvtGraphNodeCardStrategy } from '../dvt/dvtGraphNodeCardStrategy';
import { sharedSourceModelGraphNodeCardStrategy } from './sharedSourceModelGraphNodeCardStrategy';
import { GraphNodeRenderer } from './GraphNodeRenderer';
import { setupGraphCard } from './graphNodeCard.test-support';

describe('Source card schema in the graph renderer', () => {
  const harness = setupGraphCard();

  it.each([false, true])(
    'renders Source schema without publication checks (writable=%s)',
    (writable) => {
      const onToggle = vi.fn();
      const onDisclosure = vi.fn();
      const onPortActivate = vi.fn();
      const node: CanonicalNode = {
        id: 'source-orders',
        name: 'orders',
        pluginId: 'dvt',
        kind: 'dvt:source',
        role: 'input',
        status: 'success',
        tags: [],
      };
      harness.render(
        <ReactFlowProvider>
          <GraphNodeRenderer
            node={node}
            selected={false}
            hovered={false}
            overlayDecoration={null}
            badges={[]}
            graphNodeCardStrategies={[sharedSourceModelGraphNodeCardStrategy]}
            data={{
              showColumns: true,
              columnPortDirections: ['source'],
              onColumnPortActivate: onPortActivate,
              onColumnDisclosureChange: onDisclosure,
              onToggleCanvasColumnOutput: writable ? onToggle : undefined,
              columns: [
                {
                  id: 'order_id',
                  name: 'order_id',
                  type: 'integer',
                  nullable: false,
                  primaryKey: true,
                  output: true,
                  sourceHandleId: 'column:source:source-orders:order_id',
                },
                { id: 'customer', name: 'customer', type: 'text', nullable: true, output: false },
              ],
            }}
          />
        </ReactFlowProvider>
      );
      const disclosure = harness.container.querySelector<HTMLButtonElement>(
        '[data-slot="graph-node-column-toggle"]'
      )!;
      act(() => {
        fireEvent.click(disclosure);
      });
      const piece = harness.container.querySelector<HTMLElement>(
        '[data-slot="graph-node-column-piece"]'
      )!;
      expect(piece.textContent).toContain('order_id');
      expect(piece.textContent).toContain('integer');
      expect(piece.textContent).toContain('PK');
      expect(piece.textContent).toContain('NN');
      expect(piece.getAttribute('data-output')).toBe('true');
      expect(piece.getAttribute('draggable')).toBe('true');
      const unpublished = harness.container.querySelector<HTMLElement>(
        '[data-slot="graph-node-column-piece"][data-field-id="customer"]'
      )!;
      expect(unpublished.textContent).toContain('customertext');
      expect(unpublished.getAttribute('data-output')).toBe('false');
      expect(unpublished.getAttribute('draggable')).toBe('false');
      expect(harness.container.querySelector('[role="tab"]')).toBeNull();
      expect(
        harness.container.querySelector('[data-slot="graph-node-column-output-state"]')
      ).toBeNull();
      expect(
        harness.container.querySelector('[data-slot="graph-node-column-output-check"]')
      ).toBeNull();
      const port = harness.container.querySelector(
        '[data-slot="canvas-node-port-handle"][data-port="source"]'
      )!;
      expect(port.getAttribute('data-handleid')).toBe('column:source:source-orders:order_id');
      act(() => {
        fireEvent.keyDown(port, { key: 'Enter' });
      });
      expect(onPortActivate).toHaveBeenCalledWith({
        direction: 'source',
        nodeId: node.id,
        columnId: 'order_id',
      });
      const dataTransfer = { setData: vi.fn(), effectAllowed: 'none' };
      act(() => {
        fireEvent.dragStart(piece, { dataTransfer });
      });
      expect(dataTransfer.setData).toHaveBeenCalledWith(
        'application/x-dvt-canvas-field',
        JSON.stringify({ nodeId: node.id, columnId: 'order_id' })
      );
      act(() => {
        fireEvent.click(disclosure);
      });
      expect(onDisclosure.mock.calls).toEqual([
        [node.id, true],
        [node.id, false],
      ]);
      expect(onToggle).not.toHaveBeenCalled();
    }
  );

  it('does not restore the removed File metric through the generic graph renderer', () => {
    const onInspectNode = vi.fn();
    const node: CanonicalNode = {
      id: 'source.auth_audit_events',
      name: 'auth_audit_events',
      pluginId: 'dvt',
      kind: 'dvt:source',
      role: 'input',
      status: 'success',
      tags: [],
      path: 'models/sources/src_dvt.yml',
      metadata: {},
    };

    harness.render(
      <GraphNodeRenderer
        node={node}
        selected={false}
        hovered={false}
        overlayDecoration={null}
        badges={[]}
        graphNodeCardStrategies={[sharedSourceModelGraphNodeCardStrategy, dvtGraphNodeCardStrategy]}
        data={{
          onInspectNode,
          presentationTruth: {
            columns: { visibleCount: 0, visibleProvenance: 'none' },
            code: {
              kind: 'workspace-file',
              path: 'models/sources/src_dvt.yml',
              language: 'yaml',
            },
          },
        }}
      />
    );

    expect(
      harness.container.querySelector(
        '[data-slot="graph-node-metric-hotspot"][aria-label^="File:"]'
      )
    ).toBeNull();
    expect(onInspectNode).not.toHaveBeenCalled();
  });
});
