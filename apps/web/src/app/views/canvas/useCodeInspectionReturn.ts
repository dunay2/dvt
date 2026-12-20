/** Transfer focus only once the approved editor is visible again. */
import { useCallback, useLayoutEffect, useRef } from 'react';
import type { CanvasExplorerProjectWorkspace } from './explorer/CanvasExplorer.types';

type Origin = Readonly<{ opener: HTMLElement | null }>;

export function currentCodeOpener(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

function restoreOpener(opener: HTMLElement | null): void {
  if (!opener?.isConnected) return;
  const panel = opener.closest('[data-slot="canvas-code-workspace-surface"]');
  if (!panel) return;
  if (panel.closest('[inert]')) return;
  const current = document.activeElement;
  if (current === document.body || current === panel) opener.focus({ preventScroll: true });
}

export type CodeInspectionWorkspace = CanvasExplorerProjectWorkspace &
  Readonly<{ active: boolean }>;

function usePendingOpener(origin: Origin | undefined, active: boolean) {
  // The graph can be revoked while the Code handoff is waiting for its editor.
  const pending = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!active && origin) return;
    if (active && origin?.opener === pending.current) restoreOpener(pending.current);
    pending.current = null;
  }, [origin, active]);
  return pending;
}

export function useCodeInspectionReturn(
  origin: Origin | undefined,
  files?: CodeInspectionWorkspace
) {
  const pending = usePendingOpener(origin, files?.active === true);
  const activate = files?.onActivate;
  return useCallback(
    async (path?: string) => {
      if (!activate || !origin) return false;
      pending.current = path === undefined ? origin.opener : null;
      const accepted = await activate(path);
      if (!accepted && pending.current === origin.opener) pending.current = null;
      return accepted;
    },
    [origin, activate, pending]
  );
}
