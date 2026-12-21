/** Translate bounded API and authoring refusals without passing their payloads to the workspace. */
import { ApiError } from '../api/createApiClient';
import { WorkspaceRejection, type WorkspaceFailureReason } from '../../ports/workspaceFailure';

export function workspaceFailureReason(error: unknown): WorkspaceFailureReason | undefined {
  if (error instanceof WorkspaceRejection) return error.reason;
  if (!(error instanceof ApiError)) return undefined;
  if (error.statusCode === 409) return 'conflict';
  return error.category === 'client' ? undefined : error.category;
}
