/** Submit StartRun to the protected API and interpret its receipt. */
import {
  RunStartReceiptUnavailableError,
  type RunStartReceipt,
  type StartRunInput,
} from '../../ports/runs';
import { ApiError, type ApiClient } from '../api/createApiClient';
import {
  isProtectedRuntimeHttpErrorEnvelope,
  normalizeProtectedRuntimeRejection,
  normalizeStartRunExpiration,
} from '../api/protectedRuntimeRejection';
import { requireStartRunReceipt } from './startRunReceipt';
import { retainStartRunRequestKey } from './startRunRequestKey';

type StartRunApiRequest = StartRunInput['workspaceScope'] &
  Pick<StartRunInput, 'selection' | 'planRef'>;

export async function postStartRun(
  apiClient: ApiClient,
  { workspaceScope, selection, planRef, retryOf }: StartRunInput
): Promise<RunStartReceipt> {
  const { tenantId, projectId, environmentId, targetAdapter } = workspaceScope;
  const request = { tenantId, projectId, environmentId, targetAdapter, selection, planRef };
  const { key, attemptId, release } = retainStartRunRequestKey(request, retryOf);
  try {
    const response = await sendStartRun(apiClient, request, key);
    const receipt = requireStartRunReceipt(response, attemptId);
    release();
    return receipt;
  } catch (error) {
    const expiration = normalizeStartRunExpiration(error);
    if (expiration !== null) {
      release();
      throw expiration;
    }
    if (isReceiptUnavailable(error))
      throw new RunStartReceiptUnavailableError(attemptId, { cause: error });
    throw error;
  }
}

async function sendStartRun(apiClient: ApiClient, request: StartRunApiRequest, key: string) {
  try {
    return await apiClient.postJson<StartRunApiRequest, unknown>('/runs/start', request, {
      headers: { 'Idempotency-Key': key },
    });
  } catch (error) {
    const rejection = normalizeProtectedRuntimeRejection(error);
    if (rejection !== null) throw rejection;
    throw error;
  }
}

function isReceiptUnavailable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  const { category, responseBody, statusCode } = error;
  if (statusCode === 408 || category === 'server') return true;
  return (
    category === 'network' ||
    category === 'response' ||
    (isProtectedRuntimeHttpErrorEnvelope(responseBody) &&
      responseBody.error.reason === 'start_run_receipt_pending')
  );
}
