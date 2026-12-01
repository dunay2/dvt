/** Retain only admitted SQL diagnostics and safe request metadata from failed queries. */
import { ModelSqlDiagnosticSchema } from '@dvt/contracts';
import { CanvasModelSqlQueryError } from '../../ports/canvasModelSql';
import { ApiError } from '../api/createApiClient';
import { isWorkspaceHttpErrorEnvelope } from '../workspace/workspaceGraphDraftHttp';

function failureReason(status: number | null) {
  if (status === 409) return 'stale';
  if (status === 401 || status === 403) return 'denied';
  return 'unavailable';
}

function diagnosticCode(value: unknown): string {
  return typeof value === 'string' && /^[a-z_]{1,80}$/.test(value) ? value : 'request_failed';
}
function correlationId(value: unknown): { requestId?: string } {
  return typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,128}$/.test(value)
    ? { requestId: value }
    : {};
}

function databaseState(value: unknown): { sqlState?: string } {
  return typeof value === 'string' && /^[0-9A-Z]{5}$/.test(value) ? { sqlState: value } : {};
}

function failureDetails(error: ApiError) {
  const envelope = isWorkspaceHttpErrorEnvelope(error.responseBody)
    ? error.responseBody.error
    : null;
  const details = envelope?.details ?? {};
  const parsed = ModelSqlDiagnosticSchema.array().max(128).safeParse(details['diagnostics']);
  const requestId = details['requestId'];
  const code = envelope?.reason;
  return {
    code: diagnosticCode(code),
    status: error.statusCode,
    diagnostics: parsed.success ? parsed.data : [],
    ...correlationId(requestId),
    ...databaseState(details['sqlState']),
  };
}

export function modelSqlQueryFailure(error: unknown): CanvasModelSqlQueryError {
  if (!(error instanceof ApiError)) return new CanvasModelSqlQueryError('unavailable');
  return new CanvasModelSqlQueryError(failureReason(error.statusCode), failureDetails(error));
}
