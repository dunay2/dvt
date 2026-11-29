/** Own the reservation and acknowledgement lifetime of one Canvas draft command. */
import { useCallback, useEffect, useRef, useState } from 'react';

type CanvasDraftCommandLease = Readonly<{
  signal: AbortSignal;
  start: () => void;
  markApplying: () => void;
  release: () => void;
}>;

function executeDraftCommand<T>(
  lease: CanvasDraftCommandLease,
  command: (signal: AbortSignal) => T | Promise<T>,
  onSettled?: (result: T, signal: AbortSignal) => T
): T | Promise<T> {
  const { signal, start, markApplying, release } = lease;
  const settle = (result: T) => (onSettled == null ? result : onSettled(result, signal));
  try {
    start();
    const result = command(signal);
    if (result instanceof Promise) {
      markApplying();
      const acknowledged = onSettled == null ? result : result.then(settle);
      return acknowledged.finally(release);
    }
    release();
    return settle(result);
  } catch (error) {
    release();
    throw error;
  }
}

export function useCanvasDraftCommandLifetime(onApplyingChange?: (applying: boolean) => void) {
  const active = useRef<AbortController | null>(null);
  const [applying, setApplying] = useState(false);
  const abort = useCallback(() => {
    active.current?.abort();
  }, []);
  useEffect(() => abort, [abort]);

  const release = useCallback(
    (controller: AbortController): void => {
      if (active.current !== controller) return;
      active.current = null;
      setApplying(false);
      onApplyingChange?.(false);
    },
    [onApplyingChange]
  );

  const run = useCallback(
    <T>(
      command: (signal: AbortSignal) => T | Promise<T>,
      onSettled?: (result: T, signal: AbortSignal) => T
    ): T | Promise<T> | null => {
      if (active.current != null) return null;
      const controller = new AbortController();
      active.current = controller;
      const lease = {
        signal: controller.signal,
        start: () => onApplyingChange?.(true),
        markApplying: () => setApplying(true),
        release: () => release(controller),
      };
      return executeDraftCommand(lease, command, onSettled);
    },
    [onApplyingChange, release]
  );

  const isApplying = useCallback(() => active.current != null, []);
  const cancel = useCallback((): void => {
    const controller = active.current;
    if (controller == null) return;
    controller.abort();
    release(controller);
  }, [release]);

  return { applying, isApplying, run, abort, cancel };
}
