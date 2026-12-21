// @vitest-environment jsdom

import type {
  WorkspaceGraphDraftReadResponse,
  WorkspaceGraphDraftSaveResponse,
} from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import { createApiWorkspaceGraphDraftAuthoringPort } from './workspaceGraphDraftAuthoring.api';
import { buildProtectedDraftRecord } from './workspaceGraphDraftAuthoring.test.fixtures';
import {
  buildDraftReadDeniedResponse,
  buildDraftReadNotFoundResponse,
  buildDraftReadOkResponse,
  buildDraftSaveConflictResponse,
  buildDraftSaveDeniedResponse,
  buildDraftSaveIdempotencyMismatchResponse,
  buildDraftSaveSavedResponse,
  buildDraftSaveUnsupportedSchemaResponse,
} from './workspaceGraphDraftProtocol.test.fixtures';
import { buildWorkspaceGraphDraftEndpoint } from './workspaceGraphDraftHttp';
import { createApiClientHarness, jsonResponse } from './workspaceApiClient.test.harness';
import {
  buildWorkspaceScope,
  installWorkspaceScopeHarness,
  setWorkspaceScope,
  type WorkspaceScope,
} from './workspaceScope.test.harness';

installWorkspaceScopeHarness();

function createAuthoringPortHarness(options: Parameters<typeof createApiClientHarness>[0] = {}): {
  requestRaw: NonNullable<Parameters<typeof createApiClientHarness>[0]>['requestRaw'];
  port: ReturnType<typeof createApiWorkspaceGraphDraftAuthoringPort>;
} {
  const { apiClient, requestRaw } = createApiClientHarness(options);

  return {
    requestRaw,
    port: createApiWorkspaceGraphDraftAuthoringPort(apiClient),
  };
}

function buildAuthoringSaveInput(
  scope: WorkspaceScope,
  overrides: Partial<{
    expectedRevision: string | null;
    idempotencyKey: string;
  }> = {}
): {
  expectedRevision: string | null;
  idempotencyKey: string;
  draft: ReturnType<typeof buildProtectedDraftRecord>['draft'];
} {
  return {
    expectedRevision: 'rev-1',
    idempotencyKey: 'idem-authoring-default',
    draft: buildProtectedDraftRecord(scope).draft,
    ...overrides,
  };
}

describe('workspaceGraphDraftAuthoring api port', () => {
  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [409, 'client'],
    [500, 'server'],
    [200, 'response'],
    [204, 'response'],
  ] as const)('classifies a broken save response for HTTP %s', async (status, category) => {
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const { port } = createAuthoringPortHarness({
      requestRaw: async () =>
        new Response(status === 204 ? null : '{broken', {
          status,
          headers: { 'Content-Type': 'application/json' },
        }),
    });
    await expect(port.saveGraphDraft(buildAuthoringSaveInput(scope))).rejects.toMatchObject({
      name: 'ApiError',
      category,
      statusCode: status,
    });
  });

  it.each([403, 409, 422])('never accepts a saved envelope carried by HTTP %s', async (status) => {
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const { port } = createAuthoringPortHarness({
      requestRaw: async () => jsonResponse(buildDraftSaveSavedResponse(scope), status),
    });
    await expect(port.saveGraphDraft(buildAuthoringSaveInput(scope))).rejects.toMatchObject({
      statusCode: status,
    });
  });

  it('does not acknowledge an invalid saved envelope', async () => {
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const { port } = createAuthoringPortHarness({
      requestRaw: async () => jsonResponse({ kind: 'saved', private: 'do not display' }),
    });
    await expect(port.saveGraphDraft(buildAuthoringSaveInput(scope))).rejects.toMatchObject({
      category: 'response',
      statusCode: 200,
    });
  });

  it('preserves canonical read envelopes for successful reads', async () => {
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const responseBody = buildDraftReadOkResponse(scope, {
      record: buildProtectedDraftRecord(scope, { revision: 'rev-authoring-1' }),
    });
    const { requestRaw, port } = createAuthoringPortHarness({
      requestRaw: async () => jsonResponse(responseBody),
    });

    await expect(port.readGraphDraft()).resolves.toEqual(responseBody);
    expect(requestRaw).toHaveBeenCalledWith(buildWorkspaceGraphDraftEndpoint(scope), {
      method: 'GET',
    });
  });

  describe.each(['read', 'save'] as const)('typed denial on %s', (operation) => {
    function challenge(
      reason: 'unauthenticated' | 'workspace_scope_denied',
      status: number
    ): Promise<WorkspaceGraphDraftReadResponse | WorkspaceGraphDraftSaveResponse> {
      const scope = buildWorkspaceScope();
      setWorkspaceScope(scope);
      const capability = {
        scope,
        mode: 'forbidden',
        canRead: false,
        canWrite: false,
        reason,
      } as const;
      const read = buildDraftReadDeniedResponse(scope, { capability });
      const denial =
        operation === 'read'
          ? read
          : buildDraftSaveDeniedResponse(scope, {
              capability,
              auditRef: { ...read.auditRef, action: 'draft_write' },
            });
      const { port } = createAuthoringPortHarness({
        requestRaw: async () => jsonResponse(denial, status),
      });
      return operation === 'read'
        ? port.readGraphDraft()
        : port.saveGraphDraft(buildAuthoringSaveInput(scope));
    }

    it.each([
      ['unauthenticated', 401],
      ['workspace_scope_denied', 403],
    ] as const)('keeps %s on HTTP %s', async (reason, status) => {
      await expect(challenge(reason, status)).resolves.toMatchObject({
        kind: 'denied',
        capability: { reason, canRead: false, canWrite: false },
      });
    });

    it.each([
      ['unauthenticated', 200],
      ['workspace_scope_denied', 200],
      ['unauthenticated', 403],
      ['workspace_scope_denied', 401],
    ] as const)('rejects %s on HTTP %s', async (reason, status) => {
      await expect(challenge(reason, status)).rejects.toMatchObject({
        name: 'ApiError',
        statusCode: status,
      });
    });
  });

  it('preserves denied read posture instead of collapsing it into a generic error', async () => {
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const responseBody = buildDraftReadDeniedResponse(scope);
    const { port } = createAuthoringPortHarness({
      requestRaw: async () => jsonResponse(responseBody, 403),
    });

    await expect(port.readGraphDraft()).resolves.toEqual(responseBody);
  });

  it.each(['read', 'save'])(
    'rejects generic authentication envelopes outside the governed %s contract',
    async (operation) => {
      const scope = buildWorkspaceScope();
      setWorkspaceScope(scope);
      const responseBody = {
        error: { type: 'unauthorized', reason: 'authentication_failed' },
      };
      const { port } = createAuthoringPortHarness({
        requestRaw: async () => jsonResponse(responseBody, 401),
      });
      const request =
        operation === 'read'
          ? port.readGraphDraft()
          : port.saveGraphDraft(buildAuthoringSaveInput(scope));
      await expect(request).rejects.toMatchObject({
        name: 'ApiError',
        statusCode: 401,
        category: 'unauthorized',
        responseBody,
      });
    }
  );

  it('maps governed 404 not-found into an explicit authoring outcome', async () => {
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const responseBody = buildDraftReadNotFoundResponse(scope);
    const { port } = createAuthoringPortHarness({
      requestRaw: async () => jsonResponse(responseBody, 404),
    });

    await expect(port.readGraphDraft()).resolves.toEqual(responseBody);
  });

  it('sends canonical save requests with structural design-graph payloads', async () => {
    const scope = buildWorkspaceScope();
    setWorkspaceScope(scope);
    const { requestRaw, port } = createAuthoringPortHarness({
      requestRaw: async () => jsonResponse(buildDraftSaveSavedResponse(scope)),
    });
    const input = buildAuthoringSaveInput(scope, {
      expectedRevision: null,
      idempotencyKey: 'idem-authoring-1',
    });

    await expect(port.saveGraphDraft(input)).resolves.toEqual(buildDraftSaveSavedResponse(scope));
    expect(requestRaw).toHaveBeenCalledWith('/workspace/graph/draft', {
      method: 'PUT',
      jsonBody: {
        scope,
        schemaVersion: 'workspace-graph-draft.v1',
        expectedRevision: 'initial',
        idempotencyKey: 'idem-authoring-1',
        draft: input.draft,
      },
    });
  });

  it.each([
    ['conflict', 409, buildDraftSaveConflictResponse, 'rev-stale'],
    ['denied', 403, buildDraftSaveDeniedResponse, 'rev-1'],
    ['unsupported schema', 422, buildDraftSaveUnsupportedSchemaResponse, 'rev-1'],
    ['idempotency mismatch', 409, buildDraftSaveIdempotencyMismatchResponse, 'rev-1'],
  ] as const)(
    'preserves a governed %s save response',
    async (_, status, buildResponse, expectedRevision) => {
      const scope = buildWorkspaceScope();
      setWorkspaceScope(scope);
      const responseBody = buildResponse(scope);
      const { port } = createAuthoringPortHarness({
        requestRaw: async () => jsonResponse(responseBody, status),
      });
      const input = buildAuthoringSaveInput(scope, { expectedRevision });
      await expect(port.saveGraphDraft(input)).resolves.toEqual(responseBody);
    }
  );
});
