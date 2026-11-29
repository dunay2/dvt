import { describe, expect, it } from 'vitest';

import type { CanonicalNode } from '../../types/canonical';
import { canvasNodePresentationBase } from './canvasNodePresentationBase';
import { canvasColumnTruth } from './canvasPresentationColumns';
import type {
  CanvasNodePresentationColumn,
  CanvasNodePresentationTruth,
} from '../../components/canvas/canvasNodePresentationTruth.contract';
import { parseCanvasColumnHandleId } from './canvasColumnHandleIdentity';
import { projectCanvasColumnLineage } from './canvasColumnLineageProjection';
import { canvasInputSlotId, type CanvasInputBinding } from './canvasInputBindings';

function source(id: string): CanonicalNode {
  return {
    id,
    name: id,
    kind: 'dvt:source',
    pluginId: 'dvt',
    role: 'input',
    status: 'idle',
    tags: [],
  };
}

const client = source('client');
const orders = source('client_orders');
const copy = source('client:copy');
const model: CanonicalNode = { ...source('model'), kind: 'dvt:transform', role: 'transform' };
const producers = [client, orders, copy];
const field: CanvasNodePresentationColumn = {
  name: 'client_id',
  type: 'integer',
  provenance: 'declared',
};
const bindings: CanvasInputBinding[] = producers.map(({ id }) => ({
  inputId: canvasInputSlotId(id, field.name),
  source: { nodeId: id, columnId: field.name },
  name: field.name,
  type: field.type,
  state: 'available',
}));

function project(
  clientColumns: readonly CanvasNodePresentationColumn[],
  modelInputs = bindings
): ReturnType<typeof projectCanvasColumnLineage> {
  const nodes = [...producers, model];
  const edges = producers.map(({ id }) => ({ sourceId: id, targetId: model.id }));
  const presentations = new Map<string, CanvasNodePresentationTruth>(
    nodes.map((node) => [
      node.id,
      {
        ...canvasNodePresentationBase({ node, nodes, edges }),
        columns: canvasColumnTruth(node === client ? clientColumns : [field], []),
        ...(node === model ? { inputBindings: modelInputs } : {}),
      },
    ])
  );
  return projectCanvasColumnLineage({
    nodes,
    edges,
    expandedNodeIds: new Set(nodes.map((node) => node.id)),
    presentations,
  });
}

describe('Canvas occurrence field endpoints', () => {
  it('resolves an aliased producer to its rendered handle and keeps homonymous occurrences independent', () => {
    const edges = project([{ ...field, sourceFieldName: 'client_id', name: 'customer_key' }]);
    expect(
      edges.map((edge) => [
        parseCanvasColumnHandleId(edge.sourceHandle),
        parseCanvasColumnHandleId(edge.targetHandle),
      ])
    ).toEqual(
      producers.map(({ id }) => [
        {
          direction: 'source',
          nodeId: id,
          columnId: id === client.id ? 'customer_key' : 'client_id',
        },
        { direction: 'target', nodeId: model.id, columnId: canvasInputSlotId(id, 'client_id') },
      ])
    );
    expect(edges[0]?.data?.sourceColumnName).toBe('customer_key');
  });

  it.each([
    { reason: 'missing', columns: [] },
    { reason: 'unpublished', columns: [{ ...field, selected: false }] },
    { reason: 'ambiguous field identity', columns: [field, { ...field, reference: 'other' }] },
    { reason: 'ambiguous card handle', columns: [field, { ...field, sourceFieldName: 'other' }] },
  ])('omits a $reason endpoint without borrowing a homonym', ({ columns }) => {
    expect(project(columns).map((edge) => edge.source)).toEqual([orders.id, copy.id]);
  });

  it('omits both associations when two producers claim the same target slot', () => {
    const sharedSlot = canvasInputSlotId(client.id, field.name);
    const conflicting = bindings.map((input) =>
      input.source.nodeId === orders.id ? { ...input, inputId: sharedSlot } : input
    );
    expect(project([field], conflicting).map((edge) => edge.source)).toEqual([copy.id]);
  });
});
