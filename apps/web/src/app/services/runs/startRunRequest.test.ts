// @vitest-environment jsdom

import { parseExecutionSelection } from '@dvt/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { StartRunInput } from '../../ports/runs';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { makePlanRef } from '../../testing/contractTestUtils';
import { ApiError, type ApiClient } from '../api/createApiClient';

import { postStartRun } from './startRunRequest';

const request: StartRunInput = {
  planRef: makePlanRef({
    uri: 's3://plans/plan.json',
    sha256: 'a'.repeat(64),
    schemaVersion: '1.0.0',
    planId: 'plan_123',
    planVersion: '1.0.0',
  }),
  workspaceScope: {
    tenantId: 'tenant-1',
    projectId: 'project-1',
    environmentId: 'env-1',
    targetAdapter: 'temporal',
  },
  selection: parseExecutionSelection({ mode: 'explicit', nodeIds: ['model_a'] }),
};

function failedThenAccepted(
  statusCode: number,
  type: string,
  reason: string
): { client: ApiClient; postedKeys: () => (string | null)[] } {
  const client: ApiClient = {
    baseUrl: 'http://localhost:3000',
    getJson: vi.fn(),
    requestRaw: vi.fn(),
    postJson: vi.fn(),
  };
  const postJson = vi.mocked(client.postJson);
  postJson.mockRejectedValueOnce(
    new ApiError({
      statusCode,
      endpoint: '/runs/start',
      category: statusCode === 409 ? 'client' : 'server',
      message: `HTTP ${statusCode}`,
      responseBody: { error: { type, reason } },
    })
  );
  postJson.mockResolvedValue({ runId: 'run_next', accepted: true });
  return {
    client,
    postedKeys: () =>
      postJson.mock.calls.map(([, , options]) =>
        new Headers(options?.headers).get('Idempotency-Key')
      ),
  };
}

describe('StartRun request key lifetime', () => {
  beforeEach(() => {
    sessionStorage.clear();
    useAuthorizationStore.setState({ principalId: 'original-actor', principalType: 'user' });
  });

  it.each([
    { principalId: 'other-actor', principalType: 'user' },
    { principalId: 'original-actor', principalType: 'service' },
  ] as const)(
    'keeps StartRun replay keys separate from $principalId ($principalType)',
    async (otherActor) => {
      const { client, postedKeys } = failedThenAccepted(
        503,
        'service_unavailable',
        'start_run_receipt_pending'
      );
      await expect(postStartRun(client, request)).rejects.toThrow();

      useAuthorizationStore.setState(otherActor);
      await postStartRun(client, request);

      useAuthorizationStore.setState({ principalId: 'original-actor', principalType: 'user' });
      await postStartRun(client, request);

      const [original, other, replay] = postedKeys();
      expect(other).not.toBe(original);
      expect(replay).toBe(original);
    }
  );

  it('does not send StartRun without an authenticated actor', async () => {
    const { client, postedKeys } = failedThenAccepted(
      503,
      'service_unavailable',
      'start_run_receipt_pending'
    );
    useAuthorizationStore.setState({ principalId: null, principalType: null });
    await expect(postStartRun(client, request)).rejects.toThrow();
    expect(postedKeys()).toEqual([]);
    expect(sessionStorage.length).toBe(0);
  });

  it('waits for a new explicit submission after an expired attempt and uses a fresh key', async () => {
    useApplicationLanguageStore.getState().configureApplicationLanguage('es');
    const { client, postedKeys } = failedThenAccepted(409, 'conflict', 'start_run_intent_expired');
    await expect(postStartRun(client, request)).rejects.toThrow('El intento caducó');
    expect(postedKeys()).toEqual([expect.stringMatching(/^start-run:/u)]);
    await expect(postStartRun(client, request)).resolves.toMatchObject({ runId: 'run_next' });
    const [expired, next] = postedKeys();
    expect(next).not.toBe(expired);
  });

  it.each([
    [503, 'service_unavailable', 'start_run_receipt_pending'],
    [409, 'conflict', 'start_run_request_key_conflict'],
  ] as const)('retains the request key after %s %s %s', async (status, type, reason) => {
    const { client, postedKeys } = failedThenAccepted(status, type, reason);
    await expect(postStartRun(client, request)).rejects.toThrow();
    await postStartRun(client, request);
    const [original, replay] = postedKeys();
    expect(replay).toBe(original);
  });
});
