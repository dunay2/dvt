import { describe, expect, it } from 'vitest';
import { areInspectorValuesEqual as same } from './canvasInspectorDraftComparison';

describe('Inspector draft equality', () => {
  it('ignores property order and absent optional values in a draft', () => {
    expect(same({ a: 5n, b: ['a', 'b'], c: undefined }, { b: ['a', 'b'], a: 5n })).toBe(true);
    expect(same({ a: 5n }, { a: 5 })).toBe(false);
    expect(same({ a: [5n, 6n] }, { a: [6n, 5n] })).toBe(false);
    expect(same({ a: null }, {})).toBe(false);
  });
  it('preserves binary types and exact plan bytes', () => {
    const value = new Uint8Array([0, 2, 255]);
    expect(same(value, value.slice())).toBe(true);
    expect(same(value, new Uint8Array([0, 0, 255]))).toBe(false);
    expect(same(value, [0, 2, 255])).toBe(false);
    expect(same([0, 2, 255], value)).toBe(false);
    expect(same([5], { 0: 5 })).toBe(false);
  });
});
