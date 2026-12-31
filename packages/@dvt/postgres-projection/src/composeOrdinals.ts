/** Compose direct Substrait emit mappings without changing field identity. */
export function composeOrdinals(outer: readonly number[], inner: readonly number[]): number[] {
  return outer.map((ordinal) => {
    const source = inner[ordinal];
    if (source === undefined) throw new RangeError('Projected field is outside the input schema.');
    return source;
  });
}
