/** Adapt admitted route changes and pane interactions to workbench activation. */
import {
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  type FocusEvent,
  type SyntheticEvent,
} from 'react';
import { useLocation, useNavigate } from 'react-router';
import { isCanvasModelRouteEntry } from '../../views/canvas/CanvasCodeRouteEntry';
import {
  WorkbenchActivation,
  type ActivateDocument,
  type DocumentFamily,
} from './workbenchContext';

type Selection = Readonly<{
  family: DocumentFamily;
  from: string;
  select: (() => void) | undefined;
}>;

function useAdmittedSelection(active: DocumentFamily, location: ReturnType<typeof useLocation>) {
  const pending = useRef<Selection | null>(null);
  useLayoutEffect(() => {
    const request = pending.current;
    pending.current = null;
    if (request?.family === active && location.state?.documentFrom === request.from) {
      request.select?.();
    }
  }, [active, location]);
  useLayoutEffect(
    () => () => {
      pending.current = null;
    },
    []
  );
  return pending;
}

export function useDocumentActivation(active: DocumentFamily) {
  const navigate = useNavigate();
  const location = useLocation();
  const pending = useAdmittedSelection(active, location);
  const activate = useCallback<ActivateDocument>(
    (family, select, prepare) => {
      pending.current = null;
      if (active === family) return select?.();
      const request = { family, from: location.key, select };
      pending.current = request;
      const reveal = (): void => {
        if (pending.current !== request) return;
        void navigate('/' + family, { state: { documentFrom: request.from } });
      };
      if (prepare) prepare(reveal);
      else reveal();
    },
    [active, location.key, navigate, pending]
  );
  return { activate, modelEntryPending: isCanvasModelRouteEntry(location.state) };
}

function isButtonPress(event: SyntheticEvent<HTMLElement>): boolean {
  return event.target instanceof Element && event.target.closest('button') != null;
}

function restorePaneFocus(pane: HTMLElement, target: HTMLElement | null): void {
  if (!target?.isConnected || !pane.contains(target)) return;
  if (target.closest('[inert]')) return;
  const owner = target.ownerDocument;
  if (owner.activeElement === owner.body) target.focus({ preventScroll: true });
}

export function usePaneActivation(family: DocumentFamily, foreground: boolean, visible: boolean) {
  const activate = useContext(WorkbenchActivation);
  const pointer = useRef(false);
  const suspendedFocus = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    pointer.current = false;
    if (!visible) suspendedFocus.current = null;
  }, [foreground, visible]);
  if (foreground) return { 'data-route-document': '/' + family };
  if (!visible) return {};
  function select(event: SyntheticEvent<HTMLElement>): void {
    // Portals in the shared header, explorer and drawer are not pane interactions.
    const pane = event.currentTarget;
    if (!(event.target instanceof Node && pane.contains(event.target))) return;
    suspendedFocus.current = null;
    activate(family, () => {
      const target = suspendedFocus.current;
      suspendedFocus.current = null;
      restorePaneFocus(pane, target);
    });
  }
  function release(): void {
    pointer.current = false;
  }
  return {
    onPointerDownCapture(event: SyntheticEvent<HTMLElement>) {
      pointer.current = true;
      // Let a button finish the action it displayed before the pane changes foreground.
      if (!isButtonPress(event)) select(event);
    },
    onClickCapture(event: SyntheticEvent<HTMLElement>) {
      if (isButtonPress(event)) select(event);
    },
    onPointerUpCapture: release,
    onPointerCancelCapture: release,
    onPointerLeave: release,
    // Session revalidation temporarily makes the visible pane inert, blurring its control.
    onBlurCapture(event: FocusEvent<HTMLElement>) {
      if (event.relatedTarget == null && event.currentTarget.closest('[inert]')) {
        suspendedFocus.current = event.target;
      }
    },
    onFocusCapture(event: SyntheticEvent<HTMLElement>) {
      if (!pointer.current) select(event);
    },
  };
}
