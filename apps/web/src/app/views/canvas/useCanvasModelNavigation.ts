/** Own the existing Model leave decision, including rejection and durable-save outcomes. */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { CanvasRelationalTreeWorkbenchHandle } from './useCanvasRelationalTreeWorkbenchHandle';
import type { RelationalApplyRejection } from './canvasRelationalTreeWorkbench.types';
import type { CanvasModelBlockedNavigation } from './CanvasModelNavigationGuard';
import type { CanvasModelPreviewPreparation } from './canvasDraftLifecycle.types';
import type { CanvasDraftStatusState } from './canvasDraftStatusState';
import type { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { formatCanvasModelOutputDependencyRejection } from './canvasCopyFormatting';

function applyError(
  result: RelationalApplyRejection,
  copy: ReturnType<typeof resolveCanvasSemanticEditorCopy>
): string {
  switch (result.reason) {
    case 'model_output_required':
    case 'model_output_dependency_unavailable':
      return formatCanvasModelOutputDependencyRejection(result);
    case 'node_unavailable':
      return copy.applyNodeUnavailable;
    default:
      return copy.applyRejected;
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
  copy: ReturnType<typeof resolveCanvasSemanticEditorCopy>;
}>) {
  const [pendingNavigation, setPendingNavigation] = useState<'canvas' | 'route' | null>(null);
  const routeNavigation = useRef<CanvasModelBlockedNavigation | null>(null);
  const afterClose = useRef<(() => void) | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [appliedForNavigation, setAppliedForNavigation] = useState(false);
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const inFlight = useRef<object | null>(null);
  const needsDraftSave = preparePreview != null && draftStatus.persistence !== 'durable';
  useEffect(
    () => () => {
      inFlight.current = null;
    },
    []
  );
  const onRouteBlocked = useCallback((navigation: CanvasModelBlockedNavigation) => {
    routeNavigation.current = navigation;
    setPendingNavigation('route');
    if (workbench.current?.hasUnappliedChanges !== true) setAppliedForNavigation(true);
  }, []);
  const clearDecision = useCallback(() => {
    afterClose.current = undefined;
    routeNavigation.current = null;
    inFlight.current = null;
    setBusy(false);
    setPendingNavigation(null);
    setNavigationError(null);
    setAppliedForNavigation(false);
  }, []);
  const navigate = useCallback(
    (target: 'canvas' | 'route') => {
      const route = routeNavigation.current;
      const continuation = afterClose.current ?? onClose;
      clearDecision();
      if (target === 'route') route?.proceed();
      else continuation();
    },
    [clearDecision, onClose]
  );
  const stay = useCallback(() => {
    const route = routeNavigation.current;
    clearDecision();
    route?.reset();
  }, [clearDecision]);
  const applyAndContinue = async () => {
    if (pendingNavigation == null || inFlight.current != null) return;
    if (appliedForNavigation) {
      setNavigationError(null);
      return;
    }
    const editor = workbench.current;
    if (editor?.canApply !== true) return;
    const decision = {};
    inFlight.current = decision;
    setBusy(true);
    try {
      const result = await editor.apply();
      if (inFlight.current !== decision) return;
      if (result.outcome === 'rejected') {
        setNavigationError(applyError(result, copy));
      } else {
        if (result.outcome === 'no_changes' && pendingNavigation === 'canvas' && !needsDraftSave) {
          navigate(pendingNavigation);
          return;
        }
        setNavigationError(null);
        setAppliedForNavigation(true);
      }
    } catch {
      if (inFlight.current === decision) setNavigationError(copy.applyRejected);
    } finally {
      if (inFlight.current === decision) {
        inFlight.current = null;
        setBusy(false);
      }
    }
  };
  useEffect(() => {
    if (!appliedForNavigation || pendingNavigation == null || navigationError != null) return;
    if (pendingNavigation === 'canvas' && preparePreview == null) {
      navigate(pendingNavigation);
      return;
    }
    if (inFlight.current != null) return;
    const decision = {};
    inFlight.current = decision;
    setBusy(true);
    void (async () => {
      try {
        const saved = await preparePreview?.();
        if (inFlight.current !== decision) return;
        if (saved?.ok !== true) {
          setNavigationError(copy.saveFailed);
          return;
        }
        navigate(pendingNavigation);
      } catch {
        if (inFlight.current === decision) setNavigationError(copy.saveFailed);
      } finally {
        if (inFlight.current === decision) {
          inFlight.current = null;
          setBusy(false);
        }
      }
    })();
  }, [
    appliedForNavigation,
    copy.saveFailed,
    navigate,
    navigationError,
    pendingNavigation,
    preparePreview,
  ]);
  const requestNavigation = (continuation?: () => void) => {
    afterClose.current = continuation;
    if (workbench.current?.hasUnappliedChanges) {
      setPendingNavigation('canvas');
    } else if (needsDraftSave) {
      setPendingNavigation('canvas');
      setAppliedForNavigation(true);
    } else {
      navigate('canvas');
    }
  };
  useEffect(() => {
    const preventLostDraft = (event: BeforeUnloadEvent) => {
      if (
        inFlight.current == null &&
        !workbench.current?.hasUnappliedChanges &&
        draftStatus.persistence === 'durable'
      )
        return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', preventLostDraft);
    return () => window.removeEventListener('beforeunload', preventLostDraft);
  }, [draftStatus.persistence, workbench]);
  return {
    onRouteBlocked,
    requestClose: requestNavigation,
    decision: {
      open: pendingNavigation != null,
      busy,
      error: navigationError,
      canApply: appliedForNavigation || workbench.current?.canApply === true,
      onStay: stay,
      onApply: () => {
        void applyAndContinue();
      },
      onDiscard: appliedForNavigation
        ? undefined
        : () => {
            workbench.current?.cancel();
            if (needsDraftSave) {
              setAppliedForNavigation(true);
            } else if (pendingNavigation != null) navigate(pendingNavigation);
          },
    },
  };
}
