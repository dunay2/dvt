/** Explicit commands and history share protected identity parsing but never accept executable SQL. */
import { randomUUID } from 'node:crypto';
import { URLSearchParams } from 'node:url';

import Fastify, { type FastifyInstance } from 'fastify';
import { describe, it, expect, vi, type Mock } from 'vitest';

import { ExperimentUnavailable } from '../../../src/application/ports/canvasPostgresExperiment.js';
import { CanvasPlanUnavailable } from '../../../src/application/ports/canvasPostgresPlanStore.js';
import { registerCanvasPostgresExperimentRoutes } from '../../../src/entrypoints/http/canvasPostgresExperimentRoutes.js';

const url =
  '/workspace/graph/canvases/canvas/transforms/model/sql/experiments?tenantId=tenant&projectId=project&environmentId=dev';
const target = {
  semanticPlanSha256: 'a'.repeat(64),
  draftRevision: 'rev',
  provenanceSha256: 'b'.repeat(64),
  sqlSha256: 'c'.repeat(64),
};
const read = url + '&' + new URLSearchParams(target);
const request = { subject: target, requestId: randomUUID(), limit: 5, targetVolume: 40 };

function setup(available = true): Readonly<{ app: FastifyInstance; list: Mock; measure: Mock }> {
  const app = Fastify({ logger: false });
  const principal = { principalId: 'reader' };
  const list = vi.fn().mockResolvedValue({ experiments: [], volumes: [] }),
    measure = vi.fn().mockResolvedValue({ status: 'completed' });
  registerCanvasPostgresExperimentRoutes(app, {
    authenticator: { authenticateBearerToken: async () => ({ ok: true, principal }) } as never,
    authorizer: {
      authorize: vi.fn(async (_user, scope) => ({
        ok: true,
        context: { principal, scope, requestId: 'request', action: scope.action },
      })),
    } as never,
    experiments: available ? { list, measure } : undefined,
    rateLimit: { max: 10, timeWindow: 60000 },
  });
  return { app, list, measure };
}

describe('Canvas experiment admission', () => {
  it('passes a single whole-model identity and only executes on explicit POST', async () => {
    const { app, list, measure } = setup();
    const response = await app.inject({ method: 'GET', url: read });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(measure).not.toHaveBeenCalled();
    const subject = { canvasId: 'canvas', transformNodeId: 'model', ...target };
    expect(list).toHaveBeenCalledExactlyOnceWith(subject, expect.anything());
    expect((await app.inject({ method: 'POST', url, payload: request })).statusCode).toBe(200);
    expect(measure).toHaveBeenCalledExactlyOnceWith({ ...request, subject }, expect.anything());
    await app.close();
  });
  it('rejects extra scope, provider options, raw SQL, subtrees and arbitrary repetition counts', async () => {
    const { app, list, measure } = setup();
    for (const payload of [
      { ...request, sql: 'select 1' },
      { ...request, subject: { ...target, canvasId: 'other' } },
      { ...request, repeats: 200 },
      { ...request, limit: 0 },
    ]) {
      expect((await app.inject({ method: 'POST', url, payload })).statusCode).toBe(400);
    }
    for (const suffix of [
      '&relationId=hidden',
      '&requestId=invalid',
      '&sql=select%201',
      '&analyze=true',
    ]) {
      expect((await app.inject({ method: 'GET', url: read + suffix })).statusCode).toBe(400);
    }
    expect(list).not.toHaveBeenCalled();
    expect(measure).not.toHaveBeenCalled();
    await app.close();
  });
  it('requires storage and redacts provider errors', async () => {
    const h = setup(false);
    expect((await h.app.inject({ method: 'GET', url: read })).statusCode).toBe(503);
    await h.app.close();
    const { app, measure } = setup();
    const cases = [
      [new ExperimentUnavailable('variant_unavailable'), 422],
      [new ExperimentUnavailable('artifact_unavailable'), 503],
      [new CanvasPlanUnavailable('access_denied'), 403],
      [new CanvasPlanUnavailable('binding_changed'), 409],
      [new Error('secret value'), 503],
    ] as const;
    for (const [cause, status] of cases) {
      measure.mockRejectedValueOnce(cause);
      const result = await app.inject({ method: 'POST', url, payload: request });
      expect(result.statusCode).toBe(status);
      expect(result.body).not.toContain('secret');
    }
    await app.close();
  });
});
