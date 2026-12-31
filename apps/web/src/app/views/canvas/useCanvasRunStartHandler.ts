/** Start an admitted Run and delegate its operational reveal to the existing layout owner. */
import { useLayoutEffect, useRef, useState } from 'react';

import { canvasViewCopy } from './copy';
import type {
  CanvasRunStartFailure,
  CanvasRunSubmission,
  SetPlanModalOpen,
  UseCanvasExecutionActionsParams,
} from './canvasExecutionActions.types';
import { executeCanvasRunStartAction } from './canvasRunStartAction';
import { presentCanvasRunStartFailure } from './canvasReadinessPresentation';
import type { PlanRunReadinessEvaluation } from './canvasPlanReadiness';

type UseCanvasRunStartHandlerArgs = Pick<
  UseCanvasExecutionActionsParams,
  'onRunStarted' | 'runsService' | 'sessionContext' | 'showBottomDrawer' | 'shellFeedback'
> & {
  observeReadiness: () => PlanRunReadinessEvaluation;
  setPlanModalOpen: SetPlanModalOpen;
  scopeKey: string;
};

export function useCanvasRunStartHandler({
  observeReadiness,
  onRunStarted,
  runsService,
  sessionContext,
  showBottomDrawer,
  setPlanModalOpen,
  shellFeedback,
  scopeKey,
}: UseCanvasRunStartHandlerArgs) {
  const lifecycle = useRef<symbol | null>(null);
  const inFlight = useRef<symbol | null>(null);
  const [submission, setSubmission] = useState<(CanvasRunSubmission & { scopeKey: string }) | null>(
    null
  );
  useLayoutEffect(() => {
    lifecycle.current = Symbol();
    return () => {
      lifecycle.current = null;
    };
  }, [scopeKey]);

  const currentSubmission = submission?.scopeKey === scopeKey ? submission : null;

  function showFailure(failure: CanvasRunStartFailure) {
    const rejection = presentCanvasRunStartFailure(failure);
    shellFeedback.error(rejection.message);
    if (failure.kind === 'receipt-unavailable') {
      setSubmission({
        scopeKey,
        status: failure.kind,
        message: rejection.message,
        attemptId: failure.attemptId,
      });
      setPlanModalOpen(true);
      return;
    }
    if (failure.kind === 'submission') {
      setSubmission({ scopeKey, status: 'rejected', message: rejection.message });
      return;
    }
    setSubmission(null);
    setPlanModalOpen(rejection.shouldOpenPlanModal);
  }

  async function handleStartRun() {
    const origin = lifecycle.current;
    if (origin == null || inFlight.current != null) return;
    inFlight.current = origin;
    setSubmission({ scopeKey, status: 'pending', message: canvasViewCopy.runStartingMessage });
    const result = await executeCanvasRunStartAction({
      observeReadiness,
      runsService,
      sessionContext,
      ...(currentSubmission?.status === 'receipt-unavailable' && {
        retryOf: currentSubmission.attemptId,
      }),
    });

    inFlight.current = null;
    if (lifecycle.current !== origin) {
      if (lifecycle.current != null) setSubmission(null);
      return;
    }

    if (!result.ok) {
      showFailure(result.failure);
      return;
    }

    setSubmission(null);
    setPlanModalOpen(false);
    showBottomDrawer();

    shellFeedback.success(canvasViewCopy.runStartedMessage);
    onRunStarted(result.runId);
  }

  return {
    handleStartRun,
    isRunPending: submission?.status === 'pending',
    runSubmission: currentSubmission,
  };
}
