/** Draft failure policy shared by autosave, explicit saves and execution readiness. */
import { workspaceFailureReason } from '../../services/workspace/workspaceFailure';
import type { DraftSaveFailureStatus, DraftSaveStatus } from './canvasDraftLifecycle.types';

export function isDraftSaveFailure(status: DraftSaveStatus): status is DraftSaveFailureStatus {
  return status !== 'idle' && status !== 'saving' && status !== 'saved';
}

export function failedDraftStatus(error: unknown): DraftSaveFailureStatus {
  return workspaceFailureReason(error) ?? 'failed';
}
