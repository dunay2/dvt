/** Exercise both protected plan routes without a provider or storage side effect. */
import { randomUUID } from 'node:crypto';
import { URLSearchParams } from 'node:url';

import Fastify, { type FastifyInstance } from 'fastify';
import { describe, it, expect, vi, type Mock } from 'vitest';

import { AUTHORIZATION_ACTION } from '../../../src/application/ports/accessDecision.js';
import { CanvasPlanUnavailable } from '../../../src/application/ports/canvasPostgresPlanStore.js';
import { CanvasTransformProjectionUnavailableError } from '../../../src/application/ports/canvasTransformSql.js';
import { registerCanvasPostgresPlanRoutes } from '../../../src/entrypoints/http/canvasPostgresPlanRoutes.js';

const path = '/workspace/graph/canvases/canvas/transforms/model/sql/plans';
const url = path + '?tenantId=tenant&projectId=project&environmentId=dev';
const target = {
  semanticPlanSha256: 'a'.repeat(64),
  draftRevision: 'rev',
  provenanceSha256: 'b'.repeat(64),
  sqlSha256: 'c'.repeat(64),
  relationId: 'r',
};
const request = { ...target, requestId: randomUUID() };
const read = url + '&' + new URLSearchParams(target);

function setup(
  allowed = true
): Readonly<{ app: FastifyInstance; authorize: Mock; list: Mock; record: Mock }> {
  const app = Fastify({ logger: false });
  const principal = { principalId: 'reader' };
  const authorize = vi.fn(async (_user, scope) =>
    allowed
      ? { ok: true, context: { principal, scope, requestId: 'request', action: scope.action } }
      : { ok: false, reason: 'tenant_access_denied' }
  );
  const list = vi.fn().mockResolvedValue([]);
  const record = vi.fn().mockResolvedValue({ requestId: request.requestId });
  registerCanvasPostgresPlanRoutes(app, {
    authenticator: { authenticateBearerToken: async () => ({ ok: true, principal }) } as never,
    authorizer: { authorize } as never,
    plans: { list, record },
    rateLimit: { max: 10, timeWindow: 60000 },
  });
  return { app, authorize, list, record };
}

describe('Canvas PostgreSQL target plan routes', () => {
  it('accepts only scoped identities on separate read and append paths', async () => {
    const h = setup();
    const listed = await h.app.inject({ method: 'GET', url: read });
    const saved = await h.app.inject({ method: 'POST', url, payload: request });
    for (const result of [listed, saved]) {
      expect(result.statusCode).toBe(200);
      expect(result.headers['cache-control']).toBe('private, no-store');
    }
    const ids = { canvasId: 'canvas', transformNodeId: 'model' };
    expect(h.list).toHaveBeenCalledExactlyOnceWith({ ...ids, ...target }, expect.anything());
    expect(h.record).toHaveBeenCalledExactlyOnceWith({ ...ids, ...request }, expect.anything());
    expect(h.authorize).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: AUTHORIZATION_ACTION.workspaceGraphDraftView }),
      expect.any(String)
    );
    await h.app.close();
  });
  it('rejects extra scope, arbitrary SQL and unsupported options before authorization', async () => {
    const h = setup();
    for (const invalid of [
      read + '&sql=select%201',
      read + '&canvasId=other',
      read + '&analyze=true',
      read.replace('environmentId=dev', ''),
    ]) {
      expect((await h.app.inject({ method: 'GET', url: invalid })).statusCode).toBe(400);
    }
    for (const change of [
      { requestId: 'oops' },
      { projectId: 'other' },
      { sql: 'DELETE FROM hidden' },
      { transformNodeId: 'x' },
      { analyze: true },
    ]) {
      expect(
        (await h.app.inject({ method: 'POST', url, payload: { ...request, ...change } })).statusCode
      ).toBe(400);
    }
    expect(
      (await h.app.inject({ method: 'POST', url: url + '&sql=1', payload: request })).statusCode
    ).toBe(400);
    expect(h.authorize).not.toHaveBeenCalled();
    await h.app.close();
  });
  it('checks graph scope before any plan access', async () => {
    const h = setup(false);
    expect((await h.app.inject({ method: 'GET', url: read })).statusCode).toBe(403);
    expect((await h.app.inject({ method: 'POST', url, payload: request })).statusCode).toBe(403);
    expect(h.list).not.toHaveBeenCalled();
    expect(h.record).not.toHaveBeenCalled();
    await h.app.close();
  });
  it.each([
    [403, new CanvasPlanUnavailable('access_denied')],
    [409, new CanvasPlanUnavailable('binding_changed')],
    [409, new CanvasPlanUnavailable('request_conflict')],
    [409, new CanvasTransformProjectionUnavailableError('canvas_changed')],
    [403, new CanvasTransformProjectionUnavailableError('file_access_denied')],
    [422, new CanvasTransformProjectionUnavailableError('projection_unsupported')],
    [503, new CanvasPlanUnavailable('planner_unavailable')],
    [503, new Error('private database details')],
  ] as const)('reports safe HTTP %s when evidence is unavailable', async (status, error) => {
    const h = setup();
    h.record.mockRejectedValueOnce(error);
    const res = await h.app.inject({ method: 'POST', url, payload: request });
    expect(res.statusCode).toBe(status);
    expect(res.body).not.toContain('private');
    await h.app.close();
  });
});
