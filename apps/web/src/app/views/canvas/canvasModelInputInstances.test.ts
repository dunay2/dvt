/** Each visible source instance is identified by its relation, never by its label. */
import { describe, it, expect } from 'vitest';
import { canvasModelInputInstances } from './canvasModelInputInstances';
describe('model input instances', () => {
  it('deduplicates hydration by id and keeps both Reads of the same producer', () => {
    const instances = canvasModelInputInstances(
      [
        { sourceNodeId: 'a', relationId: 'L' },
        { sourceNodeId: 'a', relationId: 'R' },
        { sourceNodeId: 'b', relationId: 'third' },
        { sourceNodeId: 'b', relationId: null },
        { sourceNodeId: null, relationId: 'missing' },
      ],
      [
        { sourceNodeId: 'a', relationId: 'L' },
        { sourceNodeId: 'a', relationId: 'other' },
      ]
    );
    expect([...instances]).toEqual([
      ['a', ['L', 'R', 'other']],
      ['b', ['third']],
    ]);
  });
  it('keeps unused producers at zero and drops discarded instances', () => {
    const inputs = [{ sourceNodeId: 'a', relationId: null }];
    expect(
      canvasModelInputInstances(inputs, [{ sourceNodeId: 'a', relationId: 'new' }]).get('a')
    ).toEqual(['new']);
    expect(canvasModelInputInstances(inputs, []).get('a') ?? []).toEqual([]);
  });
});
