/** Substrait DECIMAL is a signed 128-bit little-endian integer plus its declared scale. */
import { describe, expect, it } from 'vitest';

import { decimalLiteralFromText, decimalLiteralText } from '../src/index.js';

describe('Exact Substrait decimals', () => {
  it.each([
    ['100.0', 4, 1, [232, 3]],
    ['0.0050', 4, 4, [50, 0]],
    ['-0.01', 2, 2, [255, 255]],
    ['99999999999999999999999999999999999999', 38, 0, [255, 255]],
    ['-0.12345678901234567890123456789012345678', 38, 38, [178, 12]],
  ] as const)('round trips %s', (text, precision, scale, low) => {
    const decimal = decimalLiteralFromText(text);
    expect(decimal).toMatchObject({ precision, scale });
    expect(decimal.value).toHaveLength(16);
    expect(Array.from(decimal.value.slice(0, 2))).toEqual(low);
    expect(decimalLiteralText(decimal)).toBe(text);
  });
  it.each(['.', 'NaN', '1.2e3', '1.0;', ' 1', '12x', '9'.repeat(39), '0.' + '0'.repeat(39)])(
    'rejects invalid text %s',
    (bad) => {
      expect(() => decimalLiteralFromText(bad)).toThrow();
    }
  );
  it('refuses truncated, oversized and inconsistent values', () => {
    const exact = decimalLiteralFromText('100.00');
    for (const override of [
      { value: new Uint8Array(15) },
      { value: new Uint8Array(17) },
      { precision: 4 },
      { precision: 39 },
      { scale: 6 },
      { scale: -1 },
    ]) {
      expect(() => decimalLiteralText({ ...exact, ...override })).toThrow();
    }
  });
});
