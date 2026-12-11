// @vitest-environment jsdom

import {
  DbtYamlDescriptionAppliedReceiptSchema,
  DbtYamlDescriptionEditProposalSchema,
  DbtYamlDescriptionRevertedReceiptSchema,
} from '@dvt/contracts';
import { beforeEach, describe, expect, it } from 'vitest';

import { ApiError, type ApiClient, type ApiErrorCategory } from '../api/createApiClient';
import { createApiClientHarness } from '../workspace/workspaceApiClient.test.harness';
import {
  buildWorkspaceScope,
  installWorkspaceScopeHarness,
  setWorkspaceScope,
} from '../workspace/workspaceScope.test.harness';
import { createApiDbtYamlDescriptionEditPort } from './dbtYamlDescriptionEdit.api';

installWorkspaceScopeHarness();

const PROPOSAL = DbtYamlDescriptionEditProposalSchema.parse({
  schemaVersion: 'dbt-yaml-description-edit-proposal.v1',
  canvasId: 'analytics-canvas',
  resource: {
    uniqueId: 'model.analytics.orders',
    resourceType: 'model',
    name: 'orders',
    packageName: 'analytics',
  },
  path: 'models/orders.yml',
  previousDescription: 'Old description',
  nextDescription: 'New description',
  expectedContentSha256: '1'.repeat(64),
  candidateContent: 'models:\n  - name: orders\n    description: New description\n',
  candidateContentSha256: '2'.repeat(64),
  unifiedDiff: '-    description: Old description\n+    description: New description',
  proposalDigest: '3'.repeat(64),
});

const APPLIED = DbtYamlDescriptionAppliedReceiptSchema.parse({
  schemaVersion: 'dbt-yaml-description-edit-applied-receipt.v1',
  receiptId: '4'.repeat(64),
  canvasId: PROPOSAL.canvasId,
  resource: PROPOSAL.resource,
  path: PROPOSAL.path,
  previousDescription: PROPOSAL.previousDescription,
  nextDescription: PROPOSAL.nextDescription,
  expectedContentSha256: PROPOSAL.expectedContentSha256,
  appliedContentSha256: PROPOSAL.candidateContentSha256,
  proposalDigest: PROPOSAL.proposalDigest,
  idempotencyKey: 'apply-1',
  requestHash: '5'.repeat(64),
  deduplicated: false,
  analysis: {
    freshness: 'fresh',
    analysisSha256: '6'.repeat(64),
    projectContentSetSha256: '7'.repeat(64),
    targetContentSha256: PROPOSAL.candidateContentSha256,
  },
});

const REVERTED = DbtYamlDescriptionRevertedReceiptSchema.parse({
  schemaVersion: 'dbt-yaml-description-edit-reverted-receipt.v1',
  receiptId: '8'.repeat(64),
  appliedReceiptId: APPLIED.receiptId,
  canvasId: APPLIED.canvasId,
  resource: APPLIED.resource,
  path: APPLIED.path,
  restoredDescription: APPLIED.previousDescription,
  expectedContentSha256: APPLIED.appliedContentSha256,
  revertedContentSha256: '9'.repeat(64),
  idempotencyKey: 'revert-1',
  requestHash: 'a'.repeat(64),
  deduplicated: false,
  analysis: {
    freshness: 'fresh',
    analysisSha256: 'b'.repeat(64),
    projectContentSetSha256: 'c'.repeat(64),
    targetContentSha256: '9'.repeat(64),
  },
});

describe('dbtYamlDescriptionEdit API port', () => {
  beforeEach(() => {
    setWorkspaceScope(buildWorkspaceScope());
  });

  it('executes propose, apply, and revert through scoped protected endpoints', async () => {
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const responses = [PROPOSAL, APPLIED, REVERTED];
    const postJsonImpl: ApiClient['postJson'] = async <TRequest, TResponse>(
      endpoint: string,
      payload: TRequest
    ) => responses.shift() as TResponse;
    const { apiClient, postJson } = createApiClientHarness({ postJson: postJsonImpl });
    const port = createApiDbtYamlDescriptionEditPort(apiClient);

    await expect(
      port.propose({
        canvasId: PROPOSAL.canvasId,
        resourceUniqueId: PROPOSAL.resource.uniqueId,
        nextDescription: PROPOSAL.nextDescription,
      })
    ).resolves.toEqual(PROPOSAL);
    await expect(port.apply({ proposal: PROPOSAL, idempotencyKey: 'apply-1' })).resolves.toEqual(
      APPLIED
    );
    await expect(
      port.revert({ appliedReceiptId: APPLIED.receiptId, idempotencyKey: 'revert-1' })
    ).resolves.toEqual(REVERTED);

    const query = new URLSearchParams(scope).toString();
    expect(postJson.mock.calls.map(([endpoint]) => endpoint)).toEqual([
      `/workspace/dbt/description-edits/proposals?${query}`,
      `/workspace/dbt/description-edits/applications?${query}`,
      `/workspace/dbt/description-edits/reverts?${query}`,
    ]);
  });

  it('rejects malformed response data at the browser boundary', async () => {
    const postJsonImpl: ApiClient['postJson'] = async <TRequest, TResponse>(
      endpoint: string,
      payload: TRequest
    ) => ({ schemaVersion: 'wrong' }) as TResponse;
    const { apiClient } = createApiClientHarness({ postJson: postJsonImpl });
    const port = createApiDbtYamlDescriptionEditPort(apiClient);

    await expect(
      port.propose({ canvasId: 'canvas', resourceUniqueId: 'model.x', nextDescription: null })
    ).rejects.toThrowError();
  });

  it.each([
    ['client', 'dbt_yaml_description_revision_conflict', 'revision-conflict'],
    ['client', 'dbt_yaml_description_proposal_mismatch', 'proposal-conflict'],
    ['client', 'dbt_yaml_description_receipt_invalid', 'proposal-conflict'],
    ['client', 'dbt_project_file_authority_required', 'proposal-conflict'],
    ['client', 'dbt_yaml_description_idempotency_conflict', 'idempotency-conflict'],
    ['client', 'dbt_yaml_description_resource_ambiguous', 'resource-unavailable'],
    ['client', 'dbt_yaml_description_resource_not_found', 'resource-unavailable'],
    ['client', 'dbt_yaml_description_resource_unsupported', 'resource-unsupported'],
    ['client', 'dbt_yaml_description_document_invalid', 'document-invalid'],
    ['unauthorized', undefined, 'authentication-required'],
    ['forbidden', undefined, 'permission-denied'],
    ['network', undefined, 'connection-unavailable'],
    ['server', 'unexpected', 'unknown'],
  ] satisfies [ApiErrorCategory, string | undefined, string][])(
    'translates %s / %s into %s for every YAML operation',
    async (category, reason, expected) => {
      const { apiClient } = createApiClientHarness({ postJson: rejectRequest(category, reason) });
      const port = createApiDbtYamlDescriptionEditPort(apiClient);

      await expect(
        port.propose({ canvasId: 'canvas', resourceUniqueId: 'model.x', nextDescription: null })
      ).rejects.toMatchObject({ reason: expected });
      await expect(
        port.apply({ proposal: PROPOSAL, idempotencyKey: 'apply-1' })
      ).rejects.toMatchObject({ reason: expected });
      await expect(
        port.revert({ appliedReceiptId: APPLIED.receiptId, idempotencyKey: 'revert-1' })
      ).rejects.toMatchObject({ reason: expected });
    }
  );
});

function rejectRequest(
  category: ApiErrorCategory,
  reason: string | undefined
): ApiClient['postJson'] {
  return async (endpoint) => {
    throw new ApiError({
      message: 'Request failed',
      endpoint,
      category,
      statusCode: null,
      responseBody: { error: { reason } },
    });
  };
}
