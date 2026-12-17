/** Keep transient presentation state local to one opening, even when two documents share ids. */
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export function useCanvasDocumentValue<T>(canvasId: string | undefined, initial: T) {
  const open = () => ({ canvasId, value: initial, owner: Symbol() });
  const [state, setState] = useState(open);
  if (state.canvasId !== canvasId) setState(open());
  const { owner } = state;
  const active = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    active.current = owner;
    return () => {
      active.current = null;
    };
  }, [owner]);
  const isActive = useCallback(() => active.current === owner, [owner]);
  const update = useCallback(
    (reduce: (previous: T) => T) => {
      setState((current) => {
        if (current.owner !== owner) return current;
        const value = reduce(current.value);
        return Object.is(value, current.value) ? current : { ...current, value };
      });
    },
    [owner]
  );
  return [state.value, update, isActive] as const;
}
