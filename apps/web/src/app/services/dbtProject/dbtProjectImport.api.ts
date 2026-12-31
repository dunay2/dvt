/** Owned concern: adapt the canonical dbt project import rails to protected browser HTTP. */
import {
  InstallDbtProjectPackagesCommandSchema,
  DbtProjectPackagesReceiptSchema,
  DbtProjectImportCommandSchema,
  DbtProjectImportResultSchema,
  DbtProjectImportValidationReportSchema,
  ValidateDbtProjectImportRequestSchema,
} from '@dvt/contracts';

import { DbtProjectImportFailure, type IDbtProjectImportPort } from '../../ports/dbtProjectImport';
import type { ApiClient } from '../api/createApiClient';
import { readGrantedWorkspaceScope } from '../session/workspaceScopeSelectionPort';

import { rejectDbtImportRequest } from './dbtProjectImportFailure';

const DBT_PROJECT_IMPORT_ENDPOINT = '/workspace/dbt/import';
const DBT_PROJECT_IMPORT_VALIDATE_ENDPOINT = `${DBT_PROJECT_IMPORT_ENDPOINT}/validate`;

function buildScopedEndpoint(endpoint: string): string {
  const { tenantId, projectId, environmentId } = readGrantedWorkspaceScope();
  const query = new URLSearchParams({ tenantId, projectId, environmentId });
  return `${endpoint}?${query.toString()}`;
}

export function createApiDbtProjectImportPort(apiClient: ApiClient): IDbtProjectImportPort {
  return {
    async installPackages(command) {
      const parsed = InstallDbtProjectPackagesCommandSchema.parse(command);
      const result = await apiClient
        .postJson(buildScopedEndpoint(DBT_PROJECT_IMPORT_ENDPOINT + '/packages'), parsed)
        .catch(rejectDbtImportRequest);
      const receipt = DbtProjectPackagesReceiptSchema.parse(result);
      if (receipt.projectRoot !== parsed.projectRoot)
        throw new DbtProjectImportFailure('filesChanged');
      return receipt;
    },
    async validateProject(request) {
      const command = ValidateDbtProjectImportRequestSchema.parse(request);
      const payload = await apiClient
        .postJson(buildScopedEndpoint(DBT_PROJECT_IMPORT_VALIDATE_ENDPOINT), command)
        .catch(rejectDbtImportRequest);
      return DbtProjectImportValidationReportSchema.parse(payload);
    },

    async importProject(command) {
      const parsedCommand = DbtProjectImportCommandSchema.parse(command);
      const payload = await apiClient
        .postJson(buildScopedEndpoint(DBT_PROJECT_IMPORT_ENDPOINT), parsedCommand)
        .catch(rejectDbtImportRequest);
      return DbtProjectImportResultSchema.parse(payload);
    },
  };
}
