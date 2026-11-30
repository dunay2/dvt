/**
 * Owned concern: expose the edit transaction and hand accepted inspector identity to presentation.
 * @baseline ADR-0064: applying a draft preserves canonical relation identities.
 * @decision Retain staged selection after accepted Apply without clearing pending authoring state.
 * @consequence Partial and rejected writes retain their editor; explicit close is not undone.
 * @version 1.1.0
 */
import { useImperativeHandle, type ForwardedRef } from 'react';
import type { useCanvasRelationalTreeWorkbenchModel } from './useCanvasRelationalTreeWorkbenchModel';
import type {
  CanvasRelationalTreeApplyResult,
  RelationalApplyRejection,
} from './canvasRelationalTreeWorkbench.types';
import { useCanvasDraftCommandLifetime } from './useCanvasDraftCommandLifetime';

export type CanvasRelationalTreeWorkbenchHandle = Readonly<{
  hasUnappliedChanges: boolean;
  canApply: boolean;
  applyRejection: RelationalApplyRejection | null;
  applying?: boolean;
  apply: () => CanvasRelationalTreeApplyResult | Promise<CanvasRelationalTreeApplyResult>;
  cancel: () => void;
}>;

type WorkbenchModel = ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
type WorkbenchSession = WorkbenchModel['session'];

function hasApplicableDraft(session: WorkbenchSession): boolean {
  if (!session.hasDraftChanges) return false;
  if (session.hasIncompleteGraph || session.cleared) return true;
  return (
    session.output.relationId != null && session.operation != null && session.joinDraft != null
  );
}

function canApplyDraft(
  model: WorkbenchModel,
  pendingCondition: boolean,
  editInFlight: boolean
): boolean {
  if (!model.authoringAvailable) return false;
  if (pendingCondition || editInFlight) return false;
  if (model.session.sourceInputRecovery.busy) return false;
  return hasApplicableDraft(model.session);
}

function hasUnappliedDraft(session: WorkbenchSession, pendingCondition: boolean): boolean {
  return session.active && (session.hasDraftChanges || pendingCondition);
}

const unavailableApply = { outcome: 'rejected', reason: 'command_unavailable' } as const;

function settleWorkbenchApply(
  result: CanvasRelationalTreeApplyResult,
  signal: AbortSignal,
  accept: () => void
): CanvasRelationalTreeApplyResult {
  if (signal.aborted) return unavailableApply;
  if (result.outcome !== 'rejected') accept();
  return result;
}

export function useCanvasRelationalTreeWorkbenchHandle(
  ref: ForwardedRef<CanvasRelationalTreeWorkbenchHandle>,
  model: WorkbenchModel,
  {
    pendingCondition,
    directEdit,
    onAppliedSelection,
    onSettled,
  }: Readonly<{
    pendingCondition: boolean;
    directEdit: Readonly<{ pending: boolean; discard: () => void }>;
    onAppliedSelection?: (relationId: string) => void;
    onSettled?: () => void;
  }>
): CanvasRelationalTreeWorkbenchHandle {
  const { session } = model;
  const lifetime = useCanvasDraftCommandLifetime();
  const editInFlight =
    lifetime.applying || directEdit.pending || session.sourceOutputInitialization.pending;
  const canApply = canApplyDraft(model, pendingCondition, editInFlight);
  const accept = (selectedId: string | null) => {
    if (selectedId != null) onAppliedSelection?.(selectedId);
    onSettled?.();
  };
  const handle = {
    hasUnappliedChanges: editInFlight || hasUnappliedDraft(session, pendingCondition),
    applying: lifetime.applying,
    canApply,
    applyRejection: session.applyRejection,
    apply: () => {
      if (!canApply) return unavailableApply;
      const selectedId = session.staged.selectedId ?? session.occurrences.selectedId;
      return (
        lifetime.run(
          (signal) => session.apply(signal),
          (result, signal) => settleWorkbenchApply(result, signal, () => accept(selectedId))
        ) ?? unavailableApply
      );
    },
    cancel: () => {
      lifetime.cancel();
      session.cancel();
      onSettled?.();
      if (directEdit.pending) directEdit.discard();
    },
  };
  useImperativeHandle(ref, () => handle);
  return handle;
}
