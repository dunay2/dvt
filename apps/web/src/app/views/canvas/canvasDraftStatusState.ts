/** Owned concern: resolve Canvas draft recovery reasons and status labels from draft state. */
import { isDraftSaveFailure } from './canvasDraftSaveFailure';
import { workspaceFailureMessage } from './canvasWorkspaceFailureCopy';
import { canvasViewCopy } from './copy';
import type { DraftSaveStatus } from './canvasDraftLifecycle.types';

export type CanvasDraftRecoveryReason =
  'stale_conflict' | 'missing_remote' | 'projection_gap' | null;

export type CanvasDraftStatusState = {
  label: string;
  modelLabel?: string;
  tone: 'neutral' | 'warning' | 'danger';
  showReloadAction: boolean;
  persistence: 'durable' | 'pending' | 'failed' | 'blocked';
};

type CanvasDraftStatusStateArgs = {
  draftSaveStatus: DraftSaveStatus;
  recoveryReason: CanvasDraftRecoveryReason;
};

export function deriveDraftRecoveryReason({
  hasMissingRemoteDraft,
  hasStaleDraftVersion,
  hasDraftProjectionGap,
}: {
  hasMissingRemoteDraft: boolean;
  hasStaleDraftVersion: boolean;
  hasDraftProjectionGap: boolean;
}): CanvasDraftRecoveryReason {
  if (hasStaleDraftVersion) {
    return 'stale_conflict';
  }
  if (hasMissingRemoteDraft) {
    return 'missing_remote';
  }
  if (hasDraftProjectionGap) {
    return 'projection_gap';
  }
  return null;
}

export function resolveCanvasDraftRecoveryBootstrapDetail(
  recoveryReason: CanvasDraftRecoveryReason
): string {
  switch (recoveryReason) {
    case 'stale_conflict':
      return canvasViewCopy.staleDraftMessage;
    case 'missing_remote':
      return canvasViewCopy.missingRemoteDraftMessage;
    case 'projection_gap':
      return canvasViewCopy.draftProjectionGapMessage;
    default:
      return canvasViewCopy.routeLoadingMessage;
  }
}

export function draftSaveFailureLabel(status: DraftSaveStatus = 'failed'): string {
  const reason = isDraftSaveFailure(status) && status !== 'failed' ? status : undefined;
  return workspaceFailureMessage(canvasViewCopy, canvasViewCopy.draftSaveFailedLabel, reason);
}

function resolveNeutralDraftStatusLabel(
  draftSaveStatus: CanvasDraftStatusStateArgs['draftSaveStatus']
): string {
  switch (draftSaveStatus) {
    case 'saving':
      return canvasViewCopy.savingDraftLabel;
    case 'saved':
      return canvasViewCopy.draftSavedLabel;
    case 'idle':
      return canvasViewCopy.draftSyncedLabel;
    default:
      return draftSaveFailureLabel(draftSaveStatus);
  }
}

export function deriveCanvasDraftStatusState({
  draftSaveStatus,
  recoveryReason,
}: CanvasDraftStatusStateArgs): CanvasDraftStatusState {
  switch (recoveryReason) {
    case 'stale_conflict':
      return {
        label: canvasViewCopy.staleVersionLabel,
        tone: 'danger',
        showReloadAction: true,
        persistence: 'blocked',
      };
    case 'missing_remote':
      return {
        label: canvasViewCopy.draftMissingLabel,
        tone: 'warning',
        showReloadAction: true,
        persistence: 'blocked',
      };
    case 'projection_gap':
      return {
        label: canvasViewCopy.projectionGapLabel,
        tone: 'warning',
        showReloadAction: true,
        persistence: 'blocked',
      };
    default:
      return {
        label: resolveNeutralDraftStatusLabel(draftSaveStatus),
        tone: isDraftSaveFailure(draftSaveStatus) ? 'danger' : 'neutral',
        showReloadAction: false,
        persistence:
          draftSaveStatus === 'saving'
            ? 'pending'
            : isDraftSaveFailure(draftSaveStatus)
              ? 'failed'
              : 'durable',
      };
  }
}
