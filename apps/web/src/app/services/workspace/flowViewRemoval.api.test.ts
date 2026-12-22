// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { ApiError } from '../api/createApiClient';
import { httpErrorResponse, jsonResponse } from './workspaceApiClient.test.harness';
import { WorkspaceFileRevisionConflictError } from './workspaceErrors';
import { createApiWorkspacePortHarness } from './workspacePortsApi.test.harness';
import {
  buildWorkspaceScope,
  installWorkspaceScopeHarness,
  setWorkspaceScope,
} from './workspaceScope.test.harness';

const scope = buildWorkspaceScope();
const path = 'views/Ventas Norte.flow.json';
const digest = 'a'.repeat(64);
const input = { path, scope, digest };
const receipt = { kind: 'deleted', path, contentSha256: digest };
describe('Flow view commands', () => {
  installWorkspaceScopeHarness();
  it('sends one scoped conditional delete and requires the named receipt', async () => {
    setWorkspaceScope(scope);
    const { flowViewRemovalCommand, requestRaw } = createApiWorkspacePortHarness({
      requestRaw: async () => jsonResponse(receipt),
    });
    await flowViewRemovalCommand.deleteFlowView(input);
    expect(requestRaw).toHaveBeenCalledExactlyOnceWith(
      '/workspace/files/views%2FVentas%20Norte.flow.json?tenantId=tenant-a&projectId=project-a&environmentId=env-a',
      {
        method: 'DELETE',
        jsonBody: { expectedRevision: { kind: 'content_sha256', value: digest } },
      }
    );
  });
  it('sends nothing for a retired scope or unrelated file', async () => {
    setWorkspaceScope(scope);
    const { flowViewRemovalCommand, requestRaw } = createApiWorkspacePortHarness();
    await expect(
      flowViewRemovalCommand.deleteFlowView({ ...input, path: 'models/x.sql' })
    ).rejects.toThrow();
    setWorkspaceScope({ ...scope, projectId: 'other' });
    await expect(flowViewRemovalCommand.deleteFlowView(input)).rejects.toThrow('retired scope');
    expect(requestRaw).not.toHaveBeenCalled();
  });
  it.each([
    { kind: 'unchanged' },
    { path: 'views/other.flow.json' },
    { contentSha256: 'c'.repeat(64) },
  ])('rejects an unconfirmed response %j', async (change) => {
    setWorkspaceScope(scope);
    const { flowViewRemovalCommand } = createApiWorkspacePortHarness({
      requestRaw: async () => jsonResponse({ ...receipt, ...change }),
    });
    await expect(flowViewRemovalCommand.deleteFlowView(input)).rejects.toThrow('Unconfirmed');
  });
  it('translates revision conflicts and preserves denied file access', async () => {
    setWorkspaceScope(scope);
    const { flowViewRemovalCommand, requestRaw } = createApiWorkspacePortHarness();
    requestRaw.mockResolvedValueOnce(
      httpErrorResponse({
        type: 'conflict',
        status: 409,
        reason: 'workspace_file_revision_conflict',
      })
    );
    await expect(flowViewRemovalCommand.deleteFlowView(input)).rejects.toBeInstanceOf(
      WorkspaceFileRevisionConflictError
    );
    requestRaw.mockResolvedValueOnce(
      httpErrorResponse({ type: 'forbidden', status: 403, reason: 'action_not_granted' })
    );
    await expect(flowViewRemovalCommand.deleteFlowView(input)).rejects.toBeInstanceOf(ApiError);
  });
});
