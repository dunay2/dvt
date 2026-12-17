/** Decode only the public reason and the authorized column target. Never surface provider messages. */
import { LocalDataQueryError, type LocalDataFailure } from '../../ports/localData';
import { ApiError } from '../api/createApiClient';

export function errorReason(error: unknown): LocalDataQueryError {
  if (error instanceof LocalDataQueryError) return error;
  if (!(error instanceof ApiError)) return new LocalDataQueryError('unavailable');
  if (error.statusCode === 422) return readCaptureFailure(error.responseBody);
  const status = error.statusCode as keyof typeof FAILURE_BY_STATUS;
  return new LocalDataQueryError(FAILURE_BY_STATUS[status] ?? 'unavailable');
}

const FAILURE_BY_STATUS = {
  400: 'capture-failed',
  401: 'denied',
  403: 'denied',
  404: 'not-found',
} as const;

const reasons = new Map<string, LocalDataFailure>([
  ['local_data_capture_budget', 'budget'],
  ['local_data_unsupported_source', 'relation'],
  ['local_data_unsupported_schema', 'schema'],
  ['local_data_invalid_batch', 'values'],
]);

function readCaptureFailure(response: unknown) {
  const body = response as { error?: { reason?: unknown; target?: unknown } } | null;
  const { reason, target } = body?.error ?? {};
  const failure = typeof reason === 'string' ? reasons.get(reason) : undefined;
  const column = failure === 'schema' && typeof target === 'string' ? target : undefined;
  return new LocalDataQueryError(failure ?? 'capture-failed', column);
}
