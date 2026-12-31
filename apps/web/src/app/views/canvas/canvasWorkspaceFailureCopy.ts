/** Resolve one localized recovery hint for a failed operation without rendering the exception. */
import type { WorkspaceFailureReason } from '../../ports/workspaceFailure';
import type { CanvasViewCopy } from './canvasCopy.types';

const recoveryLabels = {
  unauthorized: 'workspaceSignInHint',
  forbidden: 'workspacePermissionHint',
  network: 'workspaceConnectionHint',
  response: 'workspaceInvalidResponseHint',
  server: 'workspaceUnavailableHint',
  conflict: 'workspaceConflictHint',
} as const satisfies Record<WorkspaceFailureReason, keyof CanvasViewCopy>;

export function workspaceFailureMessage(
  copy: CanvasViewCopy,
  summary: string,
  reason: WorkspaceFailureReason | undefined
): string {
  return reason ? `${summary} ${copy[recoveryLabels[reason]]}` : summary;
}
