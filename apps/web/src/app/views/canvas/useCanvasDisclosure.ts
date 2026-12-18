/** Store presentation choices only, within the current browser tab and scoped layout. */
import { useCallback, useLayoutEffect, useState } from 'react';
import { z } from 'zod';

const schema = z.object({ compact: z.boolean().nullable(), joins: z.array(z.string()) });
type Preference = z.infer<typeof schema>;
function read(key?: string): Preference {
  const empty = { compact: null, joins: [] };
  if (!key) return empty;
  try {
    return schema.parse(JSON.parse(sessionStorage.getItem(key) ?? 'null'));
  } catch {
    return empty;
  }
}
function persist(key: string | undefined, value: Preference) {
  if (!key) return;
  try {
    if (value.compact == null && value.joins.length === 0) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Restricted browsers retain the disclosure only while this view stays mounted.
  }
}
function initial(key?: string) {
  const { compact, joins } = read(key);
  return { key, compact, joins: new Set(joins) as ReadonlySet<string> };
}
export function useCanvasDisclosure(scope: string | undefined) {
  const key = scope == null ? undefined : 'dvt:card-disclosure:v1:' + scope;
  const [view, setView] = useState(() => initial(key));
  if (view.key !== key) setView(initial(key));
  useLayoutEffect(
    () => persist(view.key, { compact: view.compact, joins: [...view.joins] }),
    [view]
  );
  function setCompactJoins(update: React.SetStateAction<ReadonlySet<string>>) {
    setView((current) => ({
      ...current,
      joins: typeof update === 'function' ? update(current.joins) : update,
    }));
  }
  return {
    compactJoins: view.joins,
    setCompactJoins,
    compact: view.compact,
    setCompact: useCallback(
      (compact: boolean | null) => setView((current) => ({ ...current, compact })),
      []
    ),
  };
}
