/** One serialized draft/CAS boundary for asynchronous column commands. */
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { jcsCanonicalize } from '@dvt/crypto';
import type { CanvasDraftSession } from './canvasDraftSession';
import type { CanvasDraftSessionCommandRunner } from './useCanvasWorkspaceDraftSession';

type Result =
  | Readonly<{ outcome: 'applied'; draftSession: CanvasDraftSession }>
  | Readonly<{ outcome: 'no_changes' }>
  | Readonly<{ outcome: 'rejected'; reason: string }>;

export function useCanvasColumnDraftCommand(
  run: CanvasDraftSessionCommandRunner,
  authority?: Readonly<{ editable: boolean }>
) {
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const lifetime = useRef(new AbortController());
  const owner = useMemo(() => ({ run, authority }), [run, authority]);
  const activeOwner = useRef(owner);
  useLayoutEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    activeOwner.current = owner;
    return () => controller.abort();
  }, [owner]);
  return useCallback(
    <T extends Result>(
      command: (draft: CanvasDraftSession, signal: AbortSignal) => Promise<T>,
      rejected: () => T
    ): Promise<T> => {
      if (owner.authority?.editable === false || activeOwner.current !== owner)
        return Promise.resolve(rejected());
      const signal = lifetime.current.signal;
      const execute = async (): Promise<T> => {
        try {
          signal.throwIfAborted();
          const snapshot = owner.run((draft) => ({ outcome: 'no_changes', draft })).draft;
          const result = await command(snapshot, signal);
          signal.throwIfAborted();
          if (result.outcome !== 'applied') return result;
          return owner.run((current) => {
            if (current !== snapshot && jcsCanonicalize(current) !== jcsCanonicalize(snapshot))
              return rejected();
            return result;
          });
        } catch {
          return rejected();
        }
      };
      const result = queue.current.then(execute, execute);
      queue.current = result;
      return result;
    },
    [owner]
  );
}
