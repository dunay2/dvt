// @vitest-environment jsdom

import { parseExecutionSelection } from '@dvt/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RunStartReceiptUnavailableError, type StartRunInput } from '../../ports/runs';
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

  async function loseReceipt(client: ApiClient): Promise<string> {
    try {
      await postStartRun(client, request);
      throw new Error('Expected to lose the receipt');
    } catch (error) {
      expect(error).toBeInstanceOf(RunStartReceiptUnavailableError);
      const attempt = (error as RunStartReceiptUnavailableError).attemptId;
      expect(attempt).toEqual(expect.any(String));
      return attempt;
    }
  }

  it('confines explicit recovery to a pending attempt without changing its transport body', async () => {
    const { client, postedKeys } = failedThenAccepted(502, 'bad_gateway', 'unavailable');
    const retryOf = await loseReceipt(client);
    expect(retryOf).not.toEqual(postedKeys()[0]);
    await postStartRun(client, { ...request, retryOf });
    expect(postedKeys()).toHaveLength(2);
    expect(postedKeys()[1]).toBe(postedKeys()[0]);
    const calls = vi.mocked(client.postJson).mock.calls;
    expect(calls[1]?.[1]).toEqual(calls[0]?.[1]);
    expect(calls[1]?.[1]).not.toHaveProperty('retryOf');
    await expect(postStartRun(client, { ...request, retryOf })).rejects.toThrow();
    expect(postedKeys()).toHaveLength(2);
    expect(sessionStorage.length).toBe(0);
  });

  it('does not create another attempt for a missing key, different actor or changed request', async () => {
    const { client, postedKeys } = failedThenAccepted(502, 'bad_gateway', 'unavailable');
    const retryOf = await loseReceipt(client);
    const changed = {
      ...request,
      planRef: makePlanRef({ ...request.planRef, planId: 'other' }),
      retryOf,
    };
    await expect(postStartRun(client, changed)).rejects.toThrow();
    useAuthorizationStore.setState({ principalId: 'different' });
    await expect(postStartRun(client, { ...request, retryOf })).rejects.toThrow();
    expect(sessionStorage.length).toBe(1);
    useAuthorizationStore.setState({ principalId: 'original-actor' });
    sessionStorage.clear();
    await expect(postStartRun(client, { ...request, retryOf })).rejects.toThrow();
    expect(sessionStorage.length).toBe(0);
    expect(postedKeys()).toHaveLength(1);
  });

  it('never sends a stale recovery against a newer pending attempt for the same plan', async () => {
    const { client, postedKeys } = failedThenAccepted(502, 'bad_gateway', 'unavailable');
    const first = await loseReceipt(client);
    await postStartRun(client, { ...request, retryOf: first });
    vi.mocked(client.postJson).mockResolvedValueOnce({ accepted: true });
    const second = await loseReceipt(client);
    expect(first).not.toBe(second);
    await expect(postStartRun(client, { ...request, retryOf: first })).rejects.toThrow();
    expect(postedKeys()).toHaveLength(3);
    await postStartRun(client, { ...request, retryOf: second });
    expect(postedKeys()[3]).toBe(postedKeys()[2]);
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

  it('replays the original request following two different inconclusive responses', async () => {
    const { client, postedKeys } = failedThenAccepted(
      503,
      'service_unavailable',
      'start_run_receipt_pending'
    );
    const retryOf = await loseReceipt(client);
    vi.mocked(client.postJson).mockRejectedValueOnce(
      new ApiError({
        category: 'server',
        statusCode: 500,
        endpoint: '/runs/start',
        message: 'HTTP 500',
      })
    );
    await expect(postStartRun(client, { ...request, retryOf })).rejects.toMatchObject({
      attemptId: retryOf,
    });
    await expect(postStartRun(client, { ...request, retryOf })).resolves.toMatchObject({
      runId: 'run_next',
    });
    expect(postedKeys()).toHaveLength(3);
    expect(new Set(postedKeys()).size).toBe(1);
    expect(sessionStorage.length).toBe(0);
  });

  it('preserves explicit capacity rejection guidance even under HTTP 503', async () => {
    const { client } = failedThenAccepted(
      503,
      'service_unavailable',
      'capacity_signal_unavailable'
    );
    await expect(postStartRun(client, request)).rejects.toThrow(
      'Execution runtime readiness is unavailable'
    );
  });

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

  it('releases a recovery only on a terminal expiration and waits for another user command', async () => {
    const { client, postedKeys } = failedThenAccepted(504, 'timeout', 'gateway_timeout');
    const retryOf = await loseReceipt(client);
    vi.mocked(client.postJson).mockRejectedValueOnce(
      new ApiError({
        endpoint: '/runs/start',
        statusCode: 409,
        category: 'client',
        message: 'HTTP 409',
        responseBody: { error: { type: 'conflict', reason: 'start_run_intent_expired' } },
      })
    );
    await expect(postStartRun(client, { ...request, retryOf })).rejects.toThrow();
    expect(sessionStorage.length).toBe(0);
    await expect(postStartRun(client, { ...request, retryOf })).rejects.toThrow();
    const [original, recovery] = postedKeys();
    expect(recovery).toBe(original);
    expect(postedKeys()).toHaveLength(2);
    await postStartRun(client, request);
    expect(postedKeys()[2]).not.toBe(recovery);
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
