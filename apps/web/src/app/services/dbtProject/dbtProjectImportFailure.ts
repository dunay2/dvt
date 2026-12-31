/** Translate stable transport diagnostics at the API boundary. */
import {
  DbtProjectImportFailure,
  type DbtProjectImportProblem,
} from '../../ports/dbtProjectImport';
import { extractHttpErrorReason } from '../api/classifyHttpError';
import { ApiError } from '../api/createApiClient';

const accessProblems = new Map<string, DbtProjectImportProblem>([
  ['network', 'network'],
  ['unauthorized', 'unauthorized'],
  ['forbidden', 'forbidden'],
]);

const problems = new Map<string, DbtProjectImportProblem>([
  ['invalid_dbt_project_import_request', 'identity'],
  ['dbt_project_import_rejected', 'rejected'],
  ['dbt_project_import_stale_receipt', 'stale'],
  ['dbt_project_import_canvas_occupied', 'occupied'],
  ['dbt_project_import_authority_conflict', 'bound'],
  ['dbt_project_import_idempotency_mismatch', 'mismatch'],
  ['dbt_project_import_projection_failed', 'projection'],
  ['dbt_project_import_in_progress', 'inProgress'],
  ['dbt_package_installation_invalid', 'invalidPackage'],
  ['dbt_package_installation_unapproved', 'notApproved'],
  ['dbt_package_installation_conflict', 'filesChanged'],
  ['dbt_package_installation_unavailable', 'installerUnavailable'],
]);

export function rejectDbtImportRequest(error: unknown): never {
  if (!(error instanceof ApiError)) throw new DbtProjectImportFailure('unknown');
  const reason = extractHttpErrorReason(error);
  const problem = problems.get(reason ?? '') ?? accessProblems.get(error.category) ?? 'unknown';
  throw new DbtProjectImportFailure(problem);
}
