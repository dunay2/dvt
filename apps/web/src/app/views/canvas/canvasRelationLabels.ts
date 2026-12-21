/** Disambiguate visible resource captions without changing graph or binding identities. */
type Caption = Readonly<{ label: string }>;

function duplicates<T>(items: readonly T[], key: (item: T) => string): ReadonlySet<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const item of items) {
    const value = key(item);
    if (seen.has(value)) repeated.add(value);
    seen.add(value);
  }
  return repeated;
}

export function distinguishRelationLabels<T extends Caption>(
  items: readonly T[],
  identity: (item: T) => string | null
): readonly T[] {
  const repeated = duplicates(items, (item) => item.label);
  if (!repeated.size) return items;
  const shortCaption = (item: T) => item.label + ' · #' + (identity(item)?.slice(-4) ?? '');
  const collisions = duplicates(items, shortCaption);
  return items.map((item) => {
    const id = identity(item);
    if (!id || !repeated.has(item.label)) return item;
    const short = shortCaption(item);
    const label = collisions.has(short) ? item.label + ' · #' + id : short;
    return { ...item, label };
  });
}
