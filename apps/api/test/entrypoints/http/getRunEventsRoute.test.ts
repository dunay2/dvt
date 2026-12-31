import { describe, expect, it, vi } from 'vitest';

import { getRunEventsRoute } from '../../../src/entrypoints/http/getRunEventsRoute.js';
import {
  readDbtStepEvidenceRoute,
  readDbtTestFailureSampleRoute,
} from '../../../src/entrypoints/http/readDbtStepEvidenceRoute.js';

function createReply(): {
  code: ReturnType<typeof vi.fn>;
  send: ReturnType<typeof vi.fn>;
  header: ReturnType<typeof vi.fn>;
} {
  return {
    code: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
    header: vi.fn().mockReturnThis(),
  };
}

function httpError(
  type: string,
  reason: string,
  target?: string
): { error: { type: string; reason: string; target?: string } } {
  return {
    error: {
      type,
      reason,
      ...(target === undefined ? {} : { target }),
    },
  };
}

function createDeps(): {
  authenticator: { authenticateBearerToken: ReturnType<typeof vi.fn> };
  authorizer: { authorize: ReturnType<typeof vi.fn> };
  useCase: { execute: ReturnType<typeof vi.fn> };
} {
  return {
    authenticator: {
      authenticateBearerToken: vi.fn().mockResolvedValue({
        ok: true,
        principal: {
          principalId: 'u',
          subjectId: 'u',
          issuer: 'i',
          audience: 'a',
          principalType: 'user',
          expiresAt: new Date('2030-01-01T00:00:00Z'),
          rawScopes: [],
          assertedTenantIds: ['tenant-a'],
          assertedProjectIds: [],
        },
      }),
    },
    authorizer: {
      authorize: vi.fn().mockResolvedValue({
        ok: true,
        context: {
          principal: {},
          scope: { tenantId: { value: 'tenant-a' } },
          action: { kind: 'query', name: 'run:logs:view' },
          requestId: 'req-1',
          authorizedAt: new Date('2026-03-19T00:00:00Z'),
        },
      }),
    },
    useCase: {
      execute: vi.fn().mockResolvedValue({ items: [{ runSeq: 1 }], nextCursor: 1 }),
    },
  };
}

describe('readDbtStepEvidenceRoute', () => {
  const request = {
    id: 'req',
    params: { runId: 'run-1', runSeq: '2' },
    query: { tenantId: 'tenant-a', projectId: 'p1', environmentId: 'dev' },
    headers: {},
  };
  it('authenticates once then requires independent data access before reading any sample', async () => {
    const deps = createDeps();
    const reply = createReply();
    await readDbtTestFailureSampleRoute(request as never, reply as never, deps as never);
    expect(reply.header).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
    expect(deps.authenticator.authenticateBearerToken).toHaveBeenCalledTimes(1);
    expect(deps.authorizer.authorize).toHaveBeenCalledTimes(2);
    expect(deps.authorizer.authorize.mock.calls[1]?.[1]).toMatchObject({
      action: { kind: 'query', name: 'workspace:source-import:view' },
    });
    expect(deps.useCase.execute).toHaveBeenCalledWith(
      { runId: 'run-1', runSeq: 2 },
      expect.anything(),
      expect.anything()
    );
  });
  it('refuses a logs-only grant before resolving a sample', async () => {
    const deps = createDeps();
    const reply = createReply();
    deps.authorizer.authorize
      .mockResolvedValueOnce({ ok: true, context: { principal: {}, scope: {} } })
      .mockResolvedValueOnce({ ok: false, reason: 'ACTION_NOT_GRANTED' });
    await readDbtTestFailureSampleRoute(request as never, reply as never, deps as never);
    expect(reply.code).toHaveBeenCalledWith(403);
    expect(deps.useCase.execute).not.toHaveBeenCalled();
  });
  it('requires an environment grant and never accepts a client location', async () => {
    const deps = createDeps();
    const reply = createReply();
    await readDbtStepEvidenceRoute(
      { ...request, query: { ...request.query, storageUri: 'file:///private' } } as never,
      reply as never,
      deps as never
    );
    expect(reply.header).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
    expect(deps.authorizer.authorize).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        resource: 'environment',
        action: { kind: 'query', name: 'run:logs:view' },
      }),
      'req'
    );
    expect(deps.useCase.execute).toHaveBeenCalledWith(
      { runId: 'run-1', runSeq: 2 },
      expect.anything()
    );
  });
  it('does not serve content after a denial', async () => {
    const deps = createDeps();
    deps.authenticator.authenticateBearerToken.mockResolvedValue({
      ok: false,
      code: 'MISSING_TOKEN',
    });
    const reply = createReply();
    await readDbtStepEvidenceRoute(request as never, reply as never, deps as never);
    expect(reply.code).toHaveBeenCalledWith(401);
    expect(deps.useCase.execute).not.toHaveBeenCalled();
  });
  it.each(['0', '2.1', '-1', '9007199254740992'])('rejects sequence %s', async (runSeq) => {
    const deps = createDeps();
    const reply = createReply();
    await readDbtStepEvidenceRoute(
      { ...request, params: { ...request.params, runSeq } } as never,
      reply as never,
      deps as never
    );
    expect(reply.code).toHaveBeenCalledWith(400);
    expect(deps.useCase.execute).not.toHaveBeenCalled();
  });
  it('collapses missing and unverifiable evidence into one safe response', async () => {
    const deps = createDeps();
    const reply = createReply();
    deps.useCase.execute.mockResolvedValue(null);
    await readDbtStepEvidenceRoute(request as never, reply as never, deps as never);
    expect(reply.code).toHaveBeenCalledWith(404);
  });
});

describe('getRunEventsRoute', () => {
  it('returns 200 with tenant-scoped run events', async () => {
    const deps = createDeps();
    const reply = createReply();

    await getRunEventsRoute(
      {
        id: 'req-1',
        headers: {},
        params: { runId: 'run-1' },
        query: { tenantId: 'tenant-a', afterSeq: '0', limit: '10' },
      } as never,
      reply as never,
      deps as never
    );

    expect(deps.useCase.execute).toHaveBeenCalledWith(
      { runId: 'run-1', afterSeq: 0, limit: 10 },
      expect.anything()
    );
    expect(reply.code).toHaveBeenCalledWith(200);
  });

  it('returns TF-C2-B evidence-bearing event payloads unchanged from the use case', async () => {
    const deps = createDeps();
    deps.useCase.execute.mockResolvedValue({
      items: [
        {
          eventId: 'evt-1',
          eventType: 'StepCompleted',
          runId: 'run-1',
          tenantId: 'tenant-a',
          projectId: 'proj-1',
          environmentId: 'env-1',
          planId: 'plan-1',
          planVersion: '1.0',
          engineAttemptId: 1,
          logicalAttemptId: 1,
          idempotencyKey: 'idem-1',
          emittedAt: '2026-04-08T10:00:00.000Z',
          persistedAt: '2026-04-08T10:00:01.000Z',
          payloadVersion: 1,
          stepId: 'step-evidence',
          payload: {
            resultEvidence: {
              executor: 'postgres',
              environmentId: 'env-1',
              sinkTable: 'analytics.orders_daily',
              rowsWritten: 42,
              startedAt: '2026-04-08T10:00:00.000Z',
              completedAt: '2026-04-08T10:00:01.000Z',
              durationMs: 1000,
            },
          },
          runSeq: 7,
        },
      ],
      nextCursor: 7,
    });
    const reply = createReply();

    await getRunEventsRoute(
      {
        id: 'req-1b',
        headers: {},
        params: { runId: 'run-1' },
        query: { tenantId: 'tenant-a', afterSeq: '0', limit: '10' },
      } as never,
      reply as never,
      deps as never
    );

    expect(reply.send).toHaveBeenCalledWith({
      items: [
        expect.objectContaining({
          eventType: 'StepCompleted',
          stepId: 'step-evidence',
          payload: expect.objectContaining({
            resultEvidence: expect.objectContaining({
              sinkTable: 'analytics.orders_daily',
              rowsWritten: 42,
            }),
          }),
        }),
      ],
      nextCursor: 7,
    });
  });

  it.each([
    {
      field: 'runId',
      params: {},
      query: { tenantId: 'tenant-a' },
      status: 400,
      reason: 'invalid_run_id',
    },
    {
      field: 'tenantId',
      params: { runId: 'run-1' },
      query: {},
      status: 403,
      reason: 'missing_tenant_scope',
    },
    {
      field: 'tenantId',
      params: { runId: 'run-1' },
      query: { tenantId: '   ' },
      status: 400,
      reason: 'invalid_tenant_id',
    },
    {
      field: 'afterSeq',
      params: { runId: 'run-1' },
      query: { tenantId: 'tenant-a', afterSeq: 'abc' },
      status: 400,
      reason: 'invalid_after_seq',
    },
  ] as const)(
    'rejects $reason with status $status',
    async ({ field, params, query, status, reason }) => {
      const deps = createDeps();
      const reply = createReply();
      await getRunEventsRoute(
        { id: 'invalid', headers: {}, params, query } as never,
        reply as never,
        deps as never
      );
      expect(reply.code).toHaveBeenCalledWith(status);
      expect(reply.send).toHaveBeenCalledWith(
        httpError(status === 403 ? 'forbidden' : 'bad_request', reason, field)
      );
      expect(deps.useCase.execute).not.toHaveBeenCalled();
    }
  );
});
