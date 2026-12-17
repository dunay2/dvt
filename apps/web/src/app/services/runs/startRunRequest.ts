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
import { retainStartRunRequestKey } from './startRunRequestKey';

type StartRunApiRequest = StartRunInput['workspaceScope'] &
  Pick<StartRunInput, 'selection' | 'planRef'>;

export async function postStartRun(
  apiClient: ApiClient,
  { workspaceScope, selection, planRef }: StartRunInput
): Promise<RunStartReceipt> {
  const { tenantId, projectId, environmentId, targetAdapter } = workspaceScope;
  const request = { tenantId, projectId, environmentId, targetAdapter, selection, planRef };
  const { key, release } = retainStartRunRequestKey(request);
  try {
    const receipt = parseRunStartReceipt(await sendStartRun(apiClient, request, key));
    release();
    return receipt;
  } catch (error) {
    const expiration = normalizeStartRunExpiration(error);
    if (expiration === null) throw error;
    release();
    throw expiration;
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
    if (isReceiptUnavailable(error)) throw new RunStartReceiptUnavailableError(error);
    throw error;
  }
}

function isReceiptUnavailable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  const { category, responseBody, statusCode } = error;
  if (statusCode === 502 || statusCode === 504) return true;
  return (
    category === 'network' ||
    category === 'response' ||
    (isProtectedRuntimeHttpErrorEnvelope(responseBody) &&
      responseBody.error.reason === 'start_run_receipt_pending')
  );
}

function parseRunStartReceipt(input: unknown): RunStartReceipt {
  if (typeof input !== 'object' || input === null) {
    throw new Error('RUN_START_RESPONSE_INVALID');
  }

  const { runId, accepted, duplicate, duplicateOf } = input as Record<string, unknown>;
  if (accepted !== true) throw new Error('RUN_START_RESPONSE_INVALID_ACCEPTED');
  return {
    runId: readReceiptText(runId, 'RUN_START_RESPONSE_INVALID_RUN_ID'),
    accepted,
    ...readDuplicateEvidence(duplicate, duplicateOf),
  };
}

function readReceiptText(value: unknown, errorCode: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(errorCode);
  return value;
}

function readDuplicateEvidence(
  duplicate: unknown,
  duplicateOf: unknown
): Pick<RunStartReceipt, 'duplicate' | 'duplicateOf'> {
  if (duplicate !== undefined && typeof duplicate !== 'boolean') {
    throw new Error('RUN_START_RESPONSE_INVALID_DUPLICATE');
  }
  return {
    ...(duplicate === undefined ? {} : { duplicate }),
    ...(duplicateOf === undefined
      ? {}
      : { duplicateOf: readReceiptText(duplicateOf, 'RUN_START_RESPONSE_INVALID_DUPLICATE_OF') }),
  };
}
