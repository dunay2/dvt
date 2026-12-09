/** Retain only admitted SQL diagnostics and safe request metadata from failed queries. */
import { ModelSqlDiagnosticSchema, WorkspaceGraphAuthoringNodeSchema } from '@dvt/contracts';
import { CanvasModelSqlQueryError, type ModelSqlFailureDetails } from '../../ports/canvasModelSql';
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

const inputFields = WorkspaceGraphAuthoringNodeSchema.shape;
const inputCauses = ['source_connection', 'source_columns', 'model_publication'] as const;

function unavailableInput(status: number | null, code: unknown, value: unknown) {
  if (status !== 422 || code !== 'input_unavailable') return {};
  if (value == null || typeof value !== 'object') return {};
  const raw = value as Record<string, unknown>;
  const cause = inputCauses.find((candidate) => candidate === raw['cause']);
  if (cause == null) return {};
  const id = inputFields.id.safeParse(raw['id']);
  const name = inputFields.name.safeParse(raw['name']);
  return id.success && name.success ? { input: { id: id.data, name: name.data, cause } } : {};
}

function failureDetails(error: ApiError): ModelSqlFailureDetails {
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
    ...unavailableInput(error.statusCode, code, details['input']),
  };
}

export function modelSqlQueryFailure(error: unknown): CanvasModelSqlQueryError {
  if (!(error instanceof ApiError)) return new CanvasModelSqlQueryError('unavailable');
  return new CanvasModelSqlQueryError(failureReason(error.statusCode), failureDetails(error));
}
