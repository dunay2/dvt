import { describe, expect, it } from 'vitest';
import { planCanvasJoinExtension } from './canvasJoinExtension';
import type { CanvasStagedOperation } from './canvasStagedOperation';

const join: CanvasStagedOperation = { id: 'existing', operation: 'left_join', inputs: ['a', 'b'] };
const scope = {
  editable: true,
  producerIds: ['existing', 'a', 'b', 'c', 'd'],
  consumedProducerIds: [],
};

describe('appending to a JOIN', () => {
  it('creates ordered binary stages for the third and fourth origins', () => {
    const first = planCanvasJoinExtension(
      { ...scope, operations: [join], outputId: join.id },
      join.id,
      'c'
    )!;
    expect(first.inputs).toEqual(['existing', 'c']);
    expect(first.operation).toBe('inner_join');
    expect(join.inputs).toEqual(['a', 'b']);
    const second = planCanvasJoinExtension(
      {
        ...scope,
        producerIds: [...scope.producerIds, first.id],
        operations: [join, first],
        outputId: first.id,
      },
      first.id,
      'd'
    )!;
    expect(second.inputs).toEqual([first.id, 'd']);
  });

  it('preserves intermediate consumers and rejects reuse of a consumed occurrence', () => {
    const downstream: CanvasStagedOperation = {
      id: 'next',
      operation: 'filter',
      inputs: ['existing'],
    };
    expect(
      planCanvasJoinExtension(
        { ...scope, operations: [join, downstream], outputId: downstream.id },
        join.id,
        'c'
      )
    ).toBeNull();
    expect(
      planCanvasJoinExtension({ ...scope, operations: [join], outputId: join.id }, join.id, 'b')
    ).toBeNull();
    expect(
      planCanvasJoinExtension({ ...scope, operations: [join], outputId: join.id }, join.id, join.id)
    ).toBeNull();
  });

  it('can extend a saved terminal JOIN through its existing relation identity', () => {
    const result = planCanvasJoinExtension(
      {
        ...scope,
        operations: [],
        outputId: join.id,
        canonicalJoinRoot: join.id,
        consumedProducerIds: [join.id, 'a', 'b'],
      },
      join.id,
      'c'
    );
    expect(result?.inputs).toEqual([join.id, 'c']);
  });
});
