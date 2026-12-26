// @vitest-environment jsdom

import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { CanonicalNode } from '../../types/canonical';
import { createDbtNodeAuthoringMetadata } from './canvasDbtAuthoringModel';
import {
  buildDraftSession,
  renderGraphHandlersHook,
  resetGraphHandlersTestDoubles,
  restoreGraphHandlersTestDoubles,
} from './useCanvasGraphHandlers.test.support';

const source: CanonicalNode = {
  id: 'source-orders',
  name: 'Orders',
  pluginId: 'dvt',
  kind: 'dvt:source',
  role: 'input',
  status: 'idle',
  tags: [],
  metadata: {
    dbt: { sourceName: 'sales', tableName: 'orders' },
    columns: [
      { name: 'order_id', type: 'integer' },
      { name: 'customer', type: 'text' },
    ],
  },
};

const model: CanonicalNode = {
  id: 'model-orders',
  name: 'Orders model',
  pluginId: 'dvt',
  kind: 'dvt:transform',
  role: 'transform',
  status: 'idle',
  tags: [],
  metadata: { dbt: { selectedSourceId: source.id } },
};

type Handlers = ReturnType<typeof renderGraphHandlersHook>;

describe('Canvas DBT model column handlers', () => {
  beforeEach(resetGraphHandlersTestDoubles);
  afterEach(restoreGraphHandlersTestDoubles);

  async function editColumns(
    input: CanonicalNode,
    change: (handlers: NonNullable<ReturnType<Handlers['latest']>>) => void
  ): Promise<CanonicalNode | undefined> {
    const draftSession = {
      ...buildDraftSession(),
      workingSet: {
        visibleNodeIds: [input.id, model.id],
        visibleEdges: [{ sourceId: input.id, targetId: model.id }],
        pendingExplicitNodeIds: [],
      },
    };
    const harness = renderGraphHandlersHook({
      canEditEdges: true,
      canonicalNodes: [input, model],
      draftSession,
    });
    try {
      await harness.render();
      await act(async () => change(harness.latest()!));
      const update = harness.setDraftSession.mock.calls[0]?.[0];
      const result = typeof update === 'function' ? update(draftSession) : update;
      return result?.localNodeCatalog?.[model.id] as CanonicalNode | undefined;
    } finally {
      harness.cleanup();
    }
  }

  it('routes an output toggle through the DBT node authoring command', async () => {
    const updated = await editColumns(source, (handlers) =>
      handlers.handleToggleCanvasColumnOutput({
        nodeId: model.id,
        columnId: 'customer',
        columnType: 'text',
        output: false,
      })
    );
    expect(updated).toBeDefined();
    expect(createDbtNodeAuthoringMetadata(updated!).projectionColumns).toEqual([
      { name: 'order_id', output: true },
      { name: 'customer', output: false },
    ]);
  });

  it('routes column reorder through the DBT node authoring command', async () => {
    const updated = await editColumns(source, (handlers) =>
      handlers.handleReorderCanvasColumnOutput({
        nodeId: model.id,
        columnId: 'customer',
        targetColumnId: 'order_id',
        placement: 'before',
      })
    );
    expect(updated).toBeDefined();
    expect(createDbtNodeAuthoringMetadata(updated!).projectionColumns).toEqual([
      { name: 'customer', output: true },
      { name: 'order_id', output: true },
    ]);
  });

  it('rejects a declared column list without an eligible upstream resource', async () => {
    const input = { ...source, metadata: { columns: source.metadata?.columns } };
    const updated = await editColumns(input, (handlers) =>
      handlers.handleToggleCanvasColumnOutput({
        nodeId: model.id,
        columnId: 'customer',
        columnType: 'text',
        output: false,
      })
    );
    expect(updated).toBeUndefined();
  });
});
