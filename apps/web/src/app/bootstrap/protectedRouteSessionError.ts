/** Map protected route admission failures to onboarding, login or runtime recovery. */
import { WorkspaceScopeSelectionError } from '../services/session/workspaceScopeSelectionPort';
import type { ApiError } from '../services/api/createApiClient';

export type AuthGateDeniedReason =
  | 'unauthenticated'
  | 'workspace_context_not_granted'
  | 'runtime_unavailable'
  | 'session_check_failed';

function hasWorkspaceContextNotGrantedBody(
  apiError: Partial<Pick<ApiError, 'responseBody'>>
): boolean {
  const body = apiError.responseBody;
  if (typeof body !== 'object' || body === null) {
    return false;
  }

  const errorBody = (body as { readonly error?: { readonly reason?: unknown } }).error;
  return errorBody?.reason === 'workspace_context_not_granted';
}

export function classifyProtectedRouteSessionError(error: unknown): AuthGateDeniedReason {
  if (error instanceof WorkspaceScopeSelectionError) return 'workspace_context_not_granted';
  return classifyRequestError(error);
}

function classifyRequestError(error: unknown): AuthGateDeniedReason {
  const apiError = error as Partial<ApiError> | null;
  switch (apiError?.statusCode) {
    case 404:
      return apiError.endpoint === '/session' ? 'runtime_unavailable' : 'session_check_failed';
    case 403:
      if (apiError.endpoint === '/workspace/context' && hasWorkspaceContextNotGrantedBody(apiError))
        return 'workspace_context_not_granted';
      return 'unauthenticated';
    case 401:
      return 'unauthenticated';
    default:
      return 'session_check_failed';
  }
}
