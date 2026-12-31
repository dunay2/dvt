/** Route close and replacement through the current Model draft decision. */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { CanvasRelationalTreeApplyResult } from './canvasRelationalTreeWorkbench.types';
import type { CanvasRelationalTreeWorkbenchHandle } from './useCanvasRelationalTreeWorkbenchHandle';
import type { CanvasModelBlockedNavigation } from './CanvasModelNavigationGuard';
import type { CanvasModelPreviewPreparation } from './canvasDraftLifecycle.types';
import type { CanvasDraftStatusState } from './canvasDraftStatusState';
import type { CanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { formatCanvasDraftApplyRejection } from './canvasDraftRejectionCopy';
import { useCanvasDraftCommandLifetime } from './useCanvasDraftCommandLifetime';

type NavigationTarget = 'canvas' | 'route';

async function settleNavigationTask<Result>(
  signal: AbortSignal,
  work: () => Result | Promise<Result>,
  handlers: Readonly<{ accept: (result: Result) => void; reject: () => void }>
): Promise<void> {
  try {
    const result = await work();
    if (!signal.aborted) handlers.accept(result);
  } catch {
    if (!signal.aborted) handlers.reject();
  }
}

export function useCanvasModelNavigation({
  workbench,
  onClose,
  preparePreview,
  draftStatus,
  copy,
}: Readonly<{
  workbench: RefObject<CanvasRelationalTreeWorkbenchHandle>;
  onClose: () => void;
  preparePreview?: CanvasModelPreviewPreparation;
  draftStatus: CanvasDraftStatusState;
  copy: CanvasSemanticEditorCopy;
}>) {
  const [pendingNavigation, setPendingNavigation] = useState<NavigationTarget | null>(null);
  const routeNavigation = useRef<CanvasModelBlockedNavigation | null>(null);
  const departure = useRef<{ continue: () => void; stay?: (() => void) | undefined } | null>(null);
  const [appliedForNavigation, setAppliedForNavigation] = useState(false);
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const { applying: busy, run, cancel, isApplying } = useCanvasDraftCommandLifetime();
  const needsDraftSave = preparePreview != null && draftStatus.persistence !== 'durable';

  const onRouteBlocked = useCallback(
    (navigation: CanvasModelBlockedNavigation) => {
      routeNavigation.current = navigation;
      setPendingNavigation('route');
      if (workbench.current?.hasUnappliedChanges !== true) setAppliedForNavigation(true);
    },
    [workbench]
  );
  const clearDecision = useCallback(() => {
    departure.current = null;
    routeNavigation.current = null;
    cancel();
    setPendingNavigation(null);
    setNavigationError(null);
    setAppliedForNavigation(false);
  }, [cancel]);
  const navigate = useCallback(
    (target: NavigationTarget) => {
      const route = routeNavigation.current;
      const continuation = departure.current?.continue ?? onClose;
      clearDecision();
      if (target === 'route') route?.proceed();
      else continuation();
    },
    [clearDecision, onClose]
  );
  const stay = useCallback(() => {
    const route = routeNavigation.current;
    const onStay = departure.current?.stay;
    clearDecision();
    route?.reset();
    onStay?.();
  }, [clearDecision]);

  const acceptApply = (result: CanvasRelationalTreeApplyResult, target: NavigationTarget) => {
    if (result.outcome === 'rejected') {
      setNavigationError(formatCanvasDraftApplyRejection(result, copy));
      return;
    }
    const continueToCanvas = target === 'canvas' && !needsDraftSave;
    if (continueToCanvas && result.outcome === 'no_changes') {
      navigate(target);
      return;
    }
    setNavigationError(null);
    setAppliedForNavigation(true);
  };
  const applyAndContinue = () => {
    if (pendingNavigation == null || isApplying()) return;
    if (appliedForNavigation) {
      setNavigationError(null);
      return;
    }
    const editor = workbench.current;
    if (editor?.canApply !== true) return;
    void run((signal) =>
      settleNavigationTask(signal, editor.apply, {
        accept: (result) => acceptApply(result, pendingNavigation),
        reject: () => setNavigationError(copy.applyRejected),
      })
    );
  };
  const awaitingSave = appliedForNavigation && navigationError == null;
  useEffect(() => {
    if (!awaitingSave || pendingNavigation == null) return;
    if (pendingNavigation === 'canvas' && preparePreview == null) {
      navigate(pendingNavigation);
      return;
    }
    const reject = () => setNavigationError(copy.saveFailed);
    void run((signal) =>
      settleNavigationTask(signal, () => preparePreview?.(), {
        accept: (result) => {
          if (result?.ok === true) navigate(pendingNavigation);
          else reject();
        },
        reject,
      })
    );
  }, [awaitingSave, copy.saveFailed, navigate, pendingNavigation, preparePreview, run]);

  const requestNavigation = (
    continuation?: () => void,
    showDecision?: () => void,
    onStay?: () => void
  ) => {
    departure.current = continuation ? { continue: continuation, stay: onStay } : null;
    const needsApply = workbench.current?.hasUnappliedChanges === true;
    if (needsApply || needsDraftSave) {
      setPendingNavigation('canvas');
      setAppliedForNavigation(!needsApply);
      showDecision?.();
      return;
    }
    navigate('canvas');
  };
  useEffect(() => {
    const preventLostDraft = (event: BeforeUnloadEvent) => {
      const editorDirty = workbench.current?.hasUnappliedChanges === true;
      const pendingSave = editorDirty || draftStatus.persistence !== 'durable';
      if (!pendingSave && !isApplying()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', preventLostDraft);
    return () => window.removeEventListener('beforeunload', preventLostDraft);
  }, [draftStatus.persistence, isApplying, workbench]);

  const discard = () => {
    workbench.current?.cancel();
    if (needsDraftSave) {
      setNavigationError(null);
      setAppliedForNavigation(true);
    } else if (pendingNavigation != null) navigate(pendingNavigation);
  };
  return {
    onRouteBlocked,
    requestClose: requestNavigation,
    decision: {
      open: pendingNavigation != null,
      busy,
      error: navigationError,
      canApply: appliedForNavigation || workbench.current?.canApply === true,
      onStay: stay,
      onApply: applyAndContinue,
      onDiscard: appliedForNavigation ? undefined : discard,
    },
  };
}
