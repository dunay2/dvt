// @vitest-environment jsdom
/** Owned concern: relational workbench reopen behavior. */
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createCanvasRelationalAuthoringDraft } from './canvasRelationalAuthoringDraft';
import { createPendingSourceOccurrence } from './relational-source-occurrence/pendingSourceOccurrence';
import { resolveCanvasDvtCompositionInputs } from './canvasDvtCompositionInputCatalog';
import {
  canonicalOutputPort,
  pendingSourceOutputPorts,
  renderOperationWorkbench,
  stagedOperation,
} from './CanvasRelationalTreeWorkbench.operation-drag.test-support';
import { createCustomerOrdersJoin } from './canvasJoin.test-support';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import {
  connectWorkbenchOutput,
  disconnectWorkbenchOutput,
  instantiateWorkbenchSource,
  stageWorkbenchOperation,
} from './CanvasRelationalTreeWorkbench.gestures.test-support';
import {
  setupWorkbenchTest,
  COPY,
  sourceRef,
  sourceNode,
  transformNode,
  edge,
  container,
  dragSourceTo,
} from './CanvasRelationalTreeWorkbench.test-support';

function textColumns(names: string[]): { name: string; type: string; nullable: boolean }[] {
  return names.map((name) => ({ name, type: 'text', nullable: true }));
}

function connectedSource(table: string, names: string[]): ReturnType<typeof sourceNode> {
  const node = sourceNode(table, table);
  return { ...node, metadata: { ...node.metadata, columns: textColumns(names) } };
}

async function connectStagedJoinToExistingOutput(): Promise<void> {
  const staged = stagedOperation('join');
  const [left, right] = Array.from(
    staged.querySelectorAll<HTMLElement>('[data-slot="canvas-relational-input-port"]')
  );
  const existingRoot = canonicalOutputPort();
  const [pendingCountry] = pendingSourceOutputPorts();
  await disconnectWorkbenchOutput(container);
  await act(async () => dragSourceTo(existingRoot, left!));
  await act(async () => dragSourceTo(pendingCountry!, right!));
  await connectWorkbenchOutput(
    container,
    staged.querySelector<HTMLElement>('[data-slot="canvas-relational-output-port"]')!
  );
}

describe('Canvas relational-tree Workbench reopen', () => {
  setupWorkbenchTest();
  it.each(['reorder', 'rename'] as const)(
    'reopens a pending occurrence without silently reconstructing its identity (%s)',
    async (change) => {
      const source = connectedSource('customers', ['customer_id', 'name']);
      const target = transformNode();
      const input = resolveCanvasDvtCompositionInputs({
        nodes: [source, target],
        edges: [edge(source.id)],
        targetNodeId: target.id,
      })[0]!;
      const occurrence = createPendingSourceOccurrence(input);
      target.metadata = {
        ...target.metadata,
        relationalAuthoringDraft: createCanvasRelationalAuthoringDraft({
          sources: [occurrence],
          operations: [],
          outputRelationId: null,
          positions: new Map(),
        }),
      };
      const before = JSON.stringify(target);
      source.metadata!.columns = textColumns(
        change === 'reorder' ? ['name', 'customer_id'] : ['other_id', 'name']
      );
      const apply = vi.fn();
      await renderOperationWorkbench(target, [source], apply);
      if (change === 'reorder') {
        expect(
          container.querySelector('[data-pending="true"][data-operator="read"]')
        ).not.toBeNull();
        expect(
          container.querySelector('[data-slot="canvas-relational-tree-unavailable"]')
        ).toBeNull();
      } else {
        expect(
          container.querySelector('[data-slot="canvas-relational-tree-unavailable"]')?.textContent
        ).toBe(COPY.relationalTreeInputIdentityUnavailableMessage);
        expect(container.querySelector('[data-slot="canvas-relational-tree-apply"]')).toBeNull();
      }
      expect(apply).not.toHaveBeenCalled();
      expect(JSON.stringify(target)).toBe(before);
    }
  );
  it('reopens an existing JOIN as a producer for a staged JOIN and a pending Source', async () => {
    const customers = connectedSource('customers', ['customer_id', 'name']);
    const orders = connectedSource('orders', ['order_id', 'customer_id']);
    const countries = connectedSource('countries', ['country_id', 'customer_id']);
    const baseDraft = createCustomerOrdersJoin({
      left: {
        nodeId: customers.id,
        schema: 'public',
        table: 'customers',
        sourceRef: sourceRef('customers'),
      },
      right: {
        nodeId: orders.id,
        schema: 'public',
        table: 'orders',
        sourceRef: sourceRef('orders'),
      },
      targetNodeId: 'transform',
    });
    const transform = applyDvtSubstraitSemanticDocument(
      transformNode(),
      encodeDvtSubstraitSemanticDocument(baseDraft)
    );
    const applied: CanvasInspectorNodeDraft[] = [];

    await renderOperationWorkbench(transform, [customers, orders, countries], (_nodeId, draft) => {
      applied.push(draft);
      return { outcome: 'no_changes' };
    });

    const start = container.querySelector<HTMLButtonElement>(
      '[data-slot="canvas-relational-tree-node"][data-operator="join"]'
    );
    expect(start).not.toBeNull();
    await act(async () => start?.click());
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-slot="canvas-relational-edit"]')!.click()
    );
    expect(
      container.querySelector('[data-slot="canvas-relational-tree-block-canvas"]')
    ).not.toBeNull();
    expect(container.querySelectorAll('[data-operator="join"]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-operator="read"]')).toHaveLength(2);

    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[data-slot="canvas-operation-output-tab"]')!
        .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
    );
    expect(container.querySelector('[data-value="output"]')?.getAttribute('data-state')).toBe(
      'active'
    );

    const countriesButton = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[data-slot="canvas-relational-tree-source"]')
    ).find((button) => button.textContent?.includes('countries'));
    expect(countriesButton?.disabled).toBe(false);
    await instantiateWorkbenchSource(countriesButton!);
    await stageWorkbenchOperation('inner-join');
    await connectStagedJoinToExistingOutput();

    expect(container.querySelectorAll('[data-operator="join"]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-operator="read"]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-slot="canvas-relational-pending-edge"]')).toHaveLength(
      2
    );
    expect(applied).toHaveLength(0);
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[data-slot="canvas-relational-tree-apply"]')
        ?.click()
    );
    expect(applied).toHaveLength(1);
    expect(applied[0]?.dvt).toMatchObject({ mode: 'substrait', shape: 'inner_join' });
    expect(applied[0]?.relationalAuthoringDraft).toEqual({
      version: 'v1',
      sources: [],
      operations: [],
      positions: expect.any(Object),
    });
    expect(Object.keys(applied[0]!.relationalAuthoringDraft!.positions).length).toBeGreaterThan(0);
  });
});
