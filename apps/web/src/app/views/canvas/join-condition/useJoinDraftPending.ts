import { useEffect, useRef } from 'react';

/** Report local JOIN edits to the existing model close and Apply guards. */
export function useJoinDraftPending(pending: boolean, onChange?: (pending: boolean) => void) {
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => {
    callback.current?.(pending);
    return () => callback.current?.(false);
  }, [pending]);
}
