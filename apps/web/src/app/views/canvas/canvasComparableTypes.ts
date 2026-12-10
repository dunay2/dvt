/** A JOIN needs a common concrete operand type, including its type parameters. */
export function haveComparableTypes(
  left: readonly (string | null)[],
  right: readonly (string | null)[]
): boolean {
  const candidates = new Set(left);
  candidates.delete(null);
  return right.some((type) => candidates.has(type));
}
