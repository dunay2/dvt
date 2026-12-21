/** Owned concern: submit Run only from a freshly admitted readiness target. */
import { RunStartReceiptUnavailableError, type IRunsPort } from '../../ports/runs';
import type { SessionContextPort } from '../../ports/sessionContext';
import type { PlanRunReadinessEvaluation } from './canvasPlanReadiness';
import type { CanvasRunStartFailure } from './canvasExecutionActions.types';
import { collectPlanSelection } from './canvasRunSelection';

export type CanvasRunStartActionResult =
  Readonly<{ ok: false; failure: CanvasRunStartFailure }> | Readonly<{ ok: true; runId: string }>;

export async function executeCanvasRunStartAction(
  args: Readonly<{
    observeReadiness: () => PlanRunReadinessEvaluation;
    runsService: IRunsPort;
    sessionContext: SessionContextPort;
    retryOf?: string;
  }>
): Promise<CanvasRunStartActionResult> {
  try {
    const readiness = args.observeReadiness();
    if (readiness.status === 'blocked')
      return { ok: false, failure: { kind: 'readiness', readiness } };
    const { plan, planRef } = readiness.target;
    const receipt = await args.runsService.startRun({
      planRef,
      workspaceScope: args.sessionContext.getWorkspaceScopeSnapshot(),
      selection: collectPlanSelection(plan),
      ...(args.retryOf !== undefined && { retryOf: args.retryOf }),
    });
    return { ok: true, runId: receipt.runId };
  } catch (error) {
    if (error instanceof RunStartReceiptUnavailableError) {
      return { ok: false, failure: { kind: 'receipt-unavailable', attemptId: error.attemptId } };
    }
    return {
      ok: false,
      failure: { kind: 'submission', message: error instanceof Error ? error.message : null },
    };
  }
}
