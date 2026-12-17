/** Exercise request correlation over the protected StartRun HTTP boundary. */
import { describe, expect, it, vi } from 'vitest';

import {
  httpError,
  invokeStartRunRoute,
  okResult,
  VALID_GENERATED_RUN_ID,
} from './startRunRoute.test.support.js';

const request = {
  headers: { 'idempotency-key': 'start-run:f76d935c-0ac6-49be-8180-70daa266be51' },
};

describe('StartRun request replay', () => {
  it('rejects unauthorized calls before resolving the request binding', async () => {
    const resolve = vi.fn();
    const { reply } = await invokeStartRunRoute({
      request,
      binding: { resolve, observeReceipt: vi.fn() },
      authorizer: {
        authorize: vi.fn().mockResolvedValue({ ok: false, reason: 'ACTION_NOT_GRANTED' }),
      },
    });
    expect(reply.statusCode).toBe(403);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('rejects a conflicting binding before delegating the command', async () => {
    const execute = vi.fn();
    const { reply } = await invokeStartRunRoute({
      request,
      binding: { resolve: vi.fn().mockResolvedValue(null), observeReceipt: vi.fn() },
      useCase: { execute },
    });
    expect(reply.statusCode).toBe(409);
    expect(reply.payload).toEqual(httpError('conflict', 'start_run_request_key_conflict'));
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    { persisted: false, status: 503 },
    { persisted: true, status: 202 },
  ])(
    'checks durable Run metadata before reporting a duplicate ($persisted)',
    async ({ persisted, status }) => {
      const execute = vi.fn().mockResolvedValue(
        okResult({
          kind: 'duplicate',
          accepted: true,
          runId: VALID_GENERATED_RUN_ID,
          duplicateOf: 'intent',
        })
      );
      const observeReceipt = vi.fn().mockResolvedValue(persisted ? 'found_run' : 'found_intent');
      const { reply } = await invokeStartRunRoute({
        request,
        binding: { resolve: vi.fn().mockResolvedValue(VALID_GENERATED_RUN_ID), observeReceipt },
        useCase: { execute },
      });
      expect(reply.statusCode).toBe(status);
      expect(execute).toHaveBeenCalledWith(
        expect.objectContaining({ runId: VALID_GENERATED_RUN_ID }),
        expect.any(Object)
      );
      expect(observeReceipt).toHaveBeenCalledWith(expect.any(Object), VALID_GENERATED_RUN_ID);
    }
  );

  it('returns a terminal conflict if the intent expires while resolving the duplicate', async () => {
    const execute = vi.fn().mockResolvedValue(
      okResult({
        kind: 'duplicate',
        accepted: true,
        runId: VALID_GENERATED_RUN_ID,
        duplicateOf: 'intent',
      })
    );
    const { reply } = await invokeStartRunRoute({
      request,
      binding: {
        resolve: vi.fn().mockResolvedValue(VALID_GENERATED_RUN_ID),
        observeReceipt: vi.fn().mockResolvedValue('expired_intent'),
      },
      useCase: { execute },
    });
    expect(reply.statusCode).toBe(409);
    expect(reply.payload).toEqual(httpError('conflict', 'start_run_intent_expired'));
  });
});
