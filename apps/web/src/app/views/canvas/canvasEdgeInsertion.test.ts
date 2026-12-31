import { describe, expect, it } from 'vitest';
import { configureConnectedOperation } from './canvasOutputConfiguration';
import { emptyGraph } from './canvasRelationalTreeDraftGraph';
import { insertOnCanvasEdge, excludedCanvasOperations } from './canvasEdgeInsertion';
import type { CanvasStagedOperation } from './canvasStagedOperation';

const join: CanvasStagedOperation = { id: 'join', operation: 'left_join', inputs: ['a', 'b'] };
const filter: CanvasStagedOperation = { id: 'filter', operation: 'filter', inputs: [null] };
const graph = { ...emptyGraph, outputRelationId: 'join', stagedOperations: [join, filter] };

describe('inserting on an occupied input', () => {
  it.each([0, 1])('preserves the opposite JOIN side on port %i', (port) => {
    const edge = { consumer: 'join', port, producer: join.inputs[port]! };
    const result = insertOnCanvasEdge(graph, edge, filter);
    expect(result?.stagedOperations.find((op) => op.id === 'join')?.inputs).toEqual(
      port === 0 ? ['filter', 'b'] : ['a', 'filter']
    );
    expect(result?.stagedOperations.find((op) => op.id === 'filter')?.inputs).toEqual([
      edge.producer,
    ]);
    expect(result?.outputRelationId).toBe('join');
    expect(excludedCanvasOperations(result!.stagedOperations, 'join')).toEqual([]);
    expect(excludedCanvasOperations(graph.stagedOperations, 'join')).toEqual([filter]);
    expect(join.inputs).toEqual(['a', 'b']);
  });
  it.each(['aggregate', 'window'] as const)(
    'rejects an unconfigured %s or a changed internal schema',
    (operation) => {
      const incoming = { ...filter, operation };
      const output = { producer: 'join', consumer: null, port: 0 };
      const input = { producer: 'a', consumer: 'join', port: 0 };
      expect(configureConnectedOperation(graph, output, incoming)).toBeNull();
      expect(configureConnectedOperation(graph, input, incoming)).toBeNull();
      expect(configureConnectedOperation(graph, input, filter)).toBeNull();
      expect(graph.outputRelationId).toBe(join.id);
      expect(join.inputs).toEqual(['a', 'b']);
    }
  );
  it('rejects a stale edge or an already occupied operation', () => {
    expect(
      insertOnCanvasEdge(graph, { producer: 'b', consumer: 'join', port: 0 }, filter)
    ).toBeNull();
    const used = { ...filter, inputs: ['a'] };
    expect(
      insertOnCanvasEdge(
        { ...graph, stagedOperations: [join, used] },
        { producer: 'a', consumer: 'join', port: 0 },
        used
      )
    ).toBeNull();
  });
  it('rewires the output once and keeps disconnected subgraphs identifiable', () => {
    const result = insertOnCanvasEdge(graph, { producer: 'join', consumer: null, port: 0 }, filter);
    expect(result?.outputRelationId).toBe('filter');
    expect(excludedCanvasOperations(result!.stagedOperations, 'filter')).toEqual([]);
    expect(excludedCanvasOperations(result!.stagedOperations, null)).toHaveLength(2);
  });
});
