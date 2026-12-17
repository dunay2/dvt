/** Transfer focus into Canvas contextual editors and restore their opener. */
import { useCallback, useLayoutEffect, useRef, type FocusEvent } from 'react';
import { findCanvasGraphNodeElement } from './canvasNodeWorkbenchDomGeometry';

type WorkbenchOpener = Readonly<{
  element: HTMLElement | null;
  fallbackSelector?: string;
  fallbackNodeId?: string;
}>;

export function focusAfterCanvasNavigation(selector: string, preferred?: string): void {
  const previous = document.activeElement;
  window.requestAnimationFrame(() => {
    if (document.activeElement !== previous && document.activeElement !== document.body) return;
    const priority = preferred ? document.querySelector<HTMLElement>(preferred) : null;
    (priority ?? document.querySelector<HTMLElement>(selector))?.focus({
      preventScroll: !priority,
    });
  });
}

function findWorkbenchOpener(opener: WorkbenchOpener | null) {
  if (opener == null) return null;
  if (opener.element?.isConnected) return opener.element;
  const node = findCanvasGraphNodeElement(opener.fallbackNodeId ?? null);
  if (node != null || opener.fallbackSelector == null) return node;
  return document.querySelector<HTMLElement>(opener.fallbackSelector);
}

export function useCanvasWorkbenchFocus() {
  const openerRef = useRef<WorkbenchOpener | null>(null);
  const capture = useCallback((fallbackSelector?: string, fallbackNodeId?: string) => {
    openerRef.current = {
      element: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      fallbackSelector,
      fallbackNodeId,
    };
  }, []);
  const restore = useCallback(() => {
    const opener = openerRef.current;
    openerRef.current = null;
    window.requestAnimationFrame(() => {
      findWorkbenchOpener(opener)?.focus({ preventScroll: true });
    });
  }, []);
  return { capture, enter: focusAfterCanvasNavigation, restore };
}

/** Recover only focus lost to a removed control, including the portalled session footer. */
export function useCanvasWorkbenchFocusRecovery() {
  const ref = useRef<HTMLDivElement>(null);
  const focused = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (focused.current?.isConnected !== false) return;
    if (document.activeElement !== document.body) return;
    const scope = ref.current;
    if (scope == null || scope.closest('[inert]') != null) return;
    const selectedCard = '[role="treeitem"][aria-selected="true"]';
    const target =
      scope.querySelector<HTMLElement>(`[data-pending-operation="true"] ${selectedCard}`) ??
      scope.querySelector<HTMLElement>(selectedCard) ??
      scope;
    target.focus({ preventScroll: true });
  });
  return {
    ref,
    onFocusCapture: (event: FocusEvent<HTMLDivElement>) => {
      focused.current = event.target;
    },
  };
}
