import { describe, expect, it } from 'vitest';
import { renameError, movePublishedSlot, setSlotInclusion } from './relationOutputEditing';

const outputs = [
  { slot: 4, alias: 'gross' },
  { slot: 1, alias: 'net' },
  { slot: 0, alias: 'tax' },
];
describe('published column editing', () => {
  it('validates aliases once for display and commit', () => {
    expect(renameError(outputs, 1, 'net')).toBeNull();
    expect(renameError(outputs, 1, ' ')).toBe('dvt_alias_required');
    expect(renameError(outputs, 1, 'gross')).toBe('dvt_alias_duplicate');
    expect(renameError(outputs, 1, 'a\0b')).toBe('dvt_semantic_field_invalid');
  });
  it('keeps semantic slots rather than inferring them from positions', () => {
    expect(movePublishedSlot(outputs, 4, 0, 'after')?.map(({ slot }) => slot)).toEqual([1, 0, 4]);
    expect(movePublishedSlot(outputs, 0, 1, 'before')?.map(({ slot }) => slot)).toEqual([4, 0, 1]);
    expect(movePublishedSlot(outputs, 0, 99, 'before')).toBeNull();
    expect(movePublishedSlot(outputs, 99, 1, 'before')).toBeNull();
    expect(movePublishedSlot(outputs, 4, 4, 'after')).toBeNull();
  });
  it('restores a column between its original neighbours', () => {
    const order = [4, 1, 0, 2];
    const reduced = setSlotInclusion(outputs, outputs[1]!, false, order);
    expect(reduced).toEqual([outputs[0], outputs[2]]);
    expect(setSlotInclusion(reduced, outputs[1]!, true, order)).toEqual(outputs);
    expect(setSlotInclusion(outputs, outputs[1]!, true, order)).toEqual(outputs);
  });
});
