/** Owned concern: adapt governed dbt YAML description transactions to protected browser HTTP. */
import {
  ApplyDbtYamlDescriptionEditRequestSchema,
  DbtYamlDescriptionAppliedReceiptSchema,
  DbtYamlDescriptionEditProposalSchema,
  DbtYamlDescriptionRevertedReceiptSchema,
  ProposeDbtYamlDescriptionEditRequestSchema,
  RevertDbtYamlDescriptionEditRequestSchema,
} from '@dvt/contracts';

import {
  DbtYamlDescriptionEditError,
  type DbtYamlDescriptionEditFailure,
  type IDbtYamlDescriptionEditPort,
} from '../../ports/dbtYamlDescriptionEdit';
import { extractHttpErrorReason } from '../api/classifyHttpError';
import { ApiError, type ApiClient, type ApiErrorCategory } from '../api/createApiClient';
import { readWorkspaceFilesScope } from '../workspace/workspaceFilesHttp';

const DBT_YAML_DESCRIPTION_EDIT_ENDPOINT = Object.freeze({
  propose: '/workspace/dbt/description-edits/proposals',
  apply: '/workspace/dbt/description-edits/applications',
  revert: '/workspace/dbt/description-edits/reverts',
} as const);

const failureByReason: ReadonlyMap<string, DbtYamlDescriptionEditFailure> = new Map([
  ['dbt_project_file_authority_required', 'proposal-conflict'],
  ['dbt_yaml_description_document_invalid', 'document-invalid'],
  ['dbt_yaml_description_idempotency_conflict', 'idempotency-conflict'],
  ['dbt_yaml_description_proposal_mismatch', 'proposal-conflict'],
  ['dbt_yaml_description_receipt_invalid', 'proposal-conflict'],
  ['dbt_yaml_description_resource_ambiguous', 'resource-unavailable'],
  ['dbt_yaml_description_resource_not_found', 'resource-unavailable'],
  ['dbt_yaml_description_resource_unsupported', 'resource-unsupported'],
  ['dbt_yaml_description_revision_conflict', 'revision-conflict'],
]);

const failureByCategory: Partial<Record<ApiErrorCategory, DbtYamlDescriptionEditFailure>> = {
  unauthorized: 'authentication-required',
  forbidden: 'permission-denied',
  network: 'connection-unavailable',
};

function buildScopedEndpoint(endpoint: string): string {
  return `${endpoint}?${new URLSearchParams(readWorkspaceFilesScope()).toString()}`;
}

function translateFailure(error: ApiError): DbtYamlDescriptionEditError {
  const reason = extractHttpErrorReason(error);
  const specificFailure = reason === undefined ? undefined : failureByReason.get(reason);
  return new DbtYamlDescriptionEditError(
    specificFailure ?? failureByCategory[error.category] ?? 'unknown'
  );
}

async function postDescriptionEdit(apiClient: ApiClient, endpoint: string, payload: unknown) {
  try {
    return await apiClient.postJson(buildScopedEndpoint(endpoint), payload);
  } catch (error) {
    if (error instanceof ApiError) throw translateFailure(error);
    throw error;
  }
}

export function createApiDbtYamlDescriptionEditPort(
  apiClient: ApiClient
): IDbtYamlDescriptionEditPort {
  return {
    async propose(request) {
      const payload = await postDescriptionEdit(
        apiClient,
        DBT_YAML_DESCRIPTION_EDIT_ENDPOINT.propose,
        ProposeDbtYamlDescriptionEditRequestSchema.parse(request)
      );
      return DbtYamlDescriptionEditProposalSchema.parse(payload);
    },

    async apply(request) {
      const payload = await postDescriptionEdit(
        apiClient,
        DBT_YAML_DESCRIPTION_EDIT_ENDPOINT.apply,
        ApplyDbtYamlDescriptionEditRequestSchema.parse(request)
      );
      return DbtYamlDescriptionAppliedReceiptSchema.parse(payload);
    },

    async revert(request) {
      const payload = await postDescriptionEdit(
        apiClient,
        DBT_YAML_DESCRIPTION_EDIT_ENDPOINT.revert,
        RevertDbtYamlDescriptionEditRequestSchema.parse(request)
      );
      return DbtYamlDescriptionRevertedReceiptSchema.parse(payload);
    },
  };
}
